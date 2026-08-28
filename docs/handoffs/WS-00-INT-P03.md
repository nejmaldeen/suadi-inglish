# WS-00 — INT-P03 — Grounded Dynamic TTS Bridge

**Verdict: READY_FOR_M01_A1_SIGNOFF_INTEGRATION**

READY here means the structural bridge is correct, tamper-resistant and
item-wise gated — it does **not** mean live-ready or E2E-ready. No Live LLM,
no STT, no signoff, and no live provider call were part of this stage.

---

## 1. Identity

| Field | Value |
| --- | --- |
| Branch | `int/p03-grounded-dynamic-tts-bridge` |
| Worktree | `C:\najm\suadi-inglish-worktrees\int-p03-grounded-dynamic-tts-bridge` |
| Base | `64454745774f3f8448c7b25659231cb35aaa6e6a` (`main`, `docs(ws-00): record integrated structural baseline`) |
| Final SHA | the branch head after the chain below, i.e. this handoff commit (recording it inline would be self-referential) |
| GitHub | `https://github.com/nejmaldeen/suadi-inglish.git` |

Pre-flight matched exactly: `HEAD` was `6445474577...` on `main`, `git status`
was clean, and neither the branch nor the worktree existed before this stage
created them.

### Commit chain (base to HEAD)

```
<this commit>  docs(int-p03): hand off the grounded dynamic TTS bridge
b5e2063        test(int-p03): cover the grounded TTS bridge contract and eligibility gate
9744d32        feat(int-p03): bridge /api/tts into the grounded session runtime
8140230        feat(int-p03): export a safe grounded session snapshot parser
6445474        docs(ws-00): record integrated structural baseline   <- base
```

No `main` edit, no merge, no rebase, no cherry-pick, no squash, no force, no
PR. Every commit lands only on `int/p03-grounded-dynamic-tts-bridge`.

---

## 2. Files

| File | Change |
| --- | --- |
| `lib/session/grounded-contracts.ts` | +9 lines: one exported wrapper, `parseGroundedSessionSnapshot`, that calls the existing private `parseSessionSnapshot`. No validation logic duplicated. |
| `app/api/tts/route.ts` | Rewritten to a discriminated union: the legacy `{scriptId}` branch is untouched in behaviour, a new grounded branch is added, and both now funnel through one shared `synthesize()` helper. |
| `lib/voice/grounded.ts` | **New.** The bridge itself: shape parsing, session reconciliation, turn lookup, text derivation, and item-wise eligibility gating. |
| `tests/tts-route-grounded.test.mjs` | **New.** 20 tests covering the grounded contract, tamper resistance, the eligibility gate, cache behaviour, and import-direction/isolation checks. |
| `docs/handoffs/WS-00-INT-P03.md` | **New.** This handoff. |

Nothing under `knowledge/`, `lib/knowledge/`, `lib/coach/`, `app/api/session/`,
`app/api/coach/`, `lib/session/grounded-runtime.ts`, `lib/voice/fish.ts`,
`lib/fish/**`, `.env.example`, `package.json`, `package-lock.json`, or
`app/page.tsx` was touched — enforced by an automated isolation test (§9).

---

## 3. Request contracts

### Legacy (unchanged wire behaviour)

```json
{ "scriptId": "coffee-v1" }
```

Exactly one key. Any extra key is a rejected request. Unknown `scriptId` is a
400. Behaviour is byte-for-byte what it was before this stage — proven by the
full pre-existing `tts-route*.test.mjs` / `tts-provider-selection.test.mjs` /
`tts-transport-isolation.test.mjs` suites passing unmodified.

### Grounded (new)

```json
{
  "mode": "grounded-session-turn",
  "session": { "...": "a GroundedLearningSession snapshot" },
  "turn_number": 2
}
```

Exactly these three keys. Any of `text`, `tts_text`, `coach_text`, `provider`,
`model`, `voice`, `voice_id`, `reference_id`, `fish_reference_id`, `api_key`,
or `scriptId` present alongside `mode: "grounded-session-turn"` is a 400
`{ "error": "Invalid voice request." }` — never merged, never ignored.

Body ceiling: **65,536 bytes**, checked on the raw request text before any
JSON parsing, for both contracts (413 if exceeded). Grounded `tts_text` is
independently bounded to **≤600 characters**, taken only from the
server-reconciled turn.

---

## 4. Mandatory grounded sequence (`lib/voice/grounded.ts` + `app/api/tts/route.ts`)

1. `parseGroundedTtsRequestShape` — exact 3-key union shape, `turn_number`
   integer in `1..MAX_GROUNDED_SESSION_TURNS`.
2. `parseGroundedSessionSnapshot(session)` — reuses the existing internal
   parser via the new wrapper, no duplicate validator.
3. `reconcileSessionSnapshot(session)` — full server-side replay from
   `module_id` / `cefr_level` / `session_seed` / `learner_transcript` history
   only; the result must canonically equal the submitted snapshot or the
   request is rejected.
4. Locate `rebuilt.turns.find(t => t.turn_number === turn_number)`.
5. Turn not found → 400.
6. `text = turn.coach_response.tts_text` — **only** source of spoken text.
7. No `text`/`tts_text` field is ever read from the client (rejected at step 1
   if present).
8. `text` must be non-empty and ≤600 chars, or 400.
9. `usedIds = turn.coach_response.used_target_item_ids ∪ used_supporting_review_item_ids`
   (the ids this specific turn's speech depends on — not the whole session).
10. For each id: `getItemById(id)` then `isLiveTutorEligible(item)`.
11. Any missing / pending / blocked / non-approved id → 409
    `{ "error": "Voice content is not approved for live tutoring." }`.
12. Eligibility (steps 1–11) runs entirely before environment/provider is
    ever read — proven in §7.
13. Only after eligibility passes does `synthesize()` call `environment()`.
14. Invalid `TTS_PROVIDER` → 503, before any cache read or fetch (shared with
    the legacy path — same `synthesize()`).
15–19. Build cache key (`buildVoiceCacheKey`), cache lookup, `generateSpeech`,
    cache set, audio response — identical machinery the legacy path already
    used.

`used_target_item_ids`/`used_supporting_review_item_ids` are read from the
**turn's own** `coach_response`, not the session-level aggregate, so a voice
request for turn *n* is gated only on what turn *n* actually says. This is
strictly narrower than gating on the whole session and cannot be widened by a
client (the field is server-derived and covered by the reconcile equality
check in step 3).

---

## 5. Tamper resistance

`reconcileSessionSnapshot` rebuilds the entire session from
`module_id`/`cefr_level`/`session_seed` plus each turn's `learner_transcript`
— nothing else from the submitted snapshot is trusted. The rebuilt object is
then compared field-for-field (`canonicalJson`) against what the client sent.
Any divergence throws before the bridge ever looks at `tts_text` or the used
ids.

One test (`tampered tts_text, used ids, source ids, or plan/grounding
identity are rejected before any provider work`) submits seven independently
tampered snapshots against the **same** session — `plan_id`, `grounding_id`,
session-level `used_target_item_ids`, session-level `source_ids`, per-turn
`coach_response.tts_text`, per-turn `used_target_item_ids`, and per-turn
`used_supporting_review_item_ids` — with `itemEligibility: () => true`
injected (so a false-negative from tamper detection would show up as a wrong
200, not a coincidental 409). All seven return 400, and the fake fetcher
records **zero** calls across all seven.

---

## 6. Eligibility implementation

`lib/voice/grounded.ts` exports `ItemEligibilityResolver` and defaults to:

```ts
const defaultItemEligibility: ItemEligibilityResolver = (id) => {
  const item = getItemById(id);
  return item !== undefined && isLiveTutorEligible(item);
};
```

No policy is redefined — `isLiveTutorEligible` from `lib/knowledge/runtime.ts`
is the single source of truth, imported and used exactly as EXP-08A.1 defined
it (`runtime_status === "approved" && live_tutor_review_status ===
"signed_off"`). `getLiveTutorGateSummary().live_tutor_enabled` is never read
by the bridge or the route — confirmed by a static source-scan test (`the
grounded bridge never reads the global live_tutor_enabled summary`), and
demonstrated dynamically: the injected-success test (§8) returns 200 while
the global flag is `false` for the whole pack.

`createTtsPostHandler({ itemEligibility })` is the one test-only injection
point (dependency injection with a default, per the brief). Production always
uses `POST = createTtsPostHandler()`, i.e. the real default resolver.

A **blocked** item can never appear in `used_target_item_ids` for a real
session, because `createLessonContext` already excludes
`runtime_status !== "approved"` items from lesson selection — blocked items
are structurally unreachable through a legitimate turn. The blocked-item case
is therefore proven two ways: a direct unit check that
`isLiveTutorEligible({ runtime_status: "approved", live_tutor_review_status:
"blocked" })` is `false` (same as `pending_native_review`), and an
injected-resolver test that models "some id in this turn is ineligible" and
confirms the route still returns 409 with zero provider calls.

---

## 7. Real M01/A1 content → 409 (proof, not narration)

```
module_id=M01, cefr_level=A1, session_seed=handoff-demo
learner_transcript="Hello. I am ready to practice."

reconciled turn 1:
  tts_text = "Hello. My name is Amal."
  used_target_item_ids = ["dialogue-m01-001"]
  used_supporting_review_item_ids = []

POST /api/tts { mode: "grounded-session-turn", session: <above>, turn_number: 1 }
  status = 409
  body   = {"error":"Voice content is not approved for live tutoring."}
  fetcher call count = 0   (the injected fetcher throws if called; it did not throw)
```

`getKnowledgeRuntimeSummary().live_tutor_gate.signed_off_count === 0`, so
`dialogue-m01-001` — like every item in the pack — is currently
`pending_native_review`. The session reconciles cleanly (nothing was
tampered); only the eligibility gate stops it. No status was changed to make
this pass or fail.

---

## 8. Injected success (dependency-injected eligibility, fake provider)

Same session/turn as §7, `itemEligibility: () => true` injected, fake
ElevenLabs fetcher:

```
provider url  = https://api.elevenlabs.io/v1/text-to-speech/v?output_format=mp3_44100_128
provider body = {"text":"Hello. My name is Amal.","model_id":"m"}
status        = 200
content-type  = audio/mpeg
provider call count = 1
audio bytes   = [73,68,51]   (the fake "ID3" bytes the harness returned)
```

`provider body.text` equals `turn.coach_response.tts_text` exactly — the
provider never sees anything the client sent, and no network call left the
process (`fetcher` was fully injected; no real Fish/ElevenLabs endpoint was
contacted).

---

## 9. Cache behaviour

Grounded cache identity: `` `grounded:${rebuilt.plan_id}:turn:${turn_number}` ``,
fed into the existing `buildVoiceCacheKey(identity, text, provider,
environment)`, which already folds in provider, voice, model and text length
— unchanged from INT-P01/P02.

| Test | Result |
| --- | --- |
| Duplicate identical grounded request | 1 provider call, 2nd request is a cache hit |
| Two different turns in one session (different `tts_text`) | 2 provider calls, distinct cache entries |
| Same turn, provider switched (Eleven → Fish) | cache miss on switch, hit again once cached |
| Eligibility rechecked before every cache read | `cache.get` is never called before the eligibility check completes (`getCalls.length === 0` on a 409) |
| Cached audio present, then eligibility turns false for an identical request | 409 is still returned; the pre-existing cache entry is never read or served |

Eligibility is not itself cached — it runs on every request, before the cache
is ever consulted, so a later signoff (or a later revocation) takes effect on
the very next request without any cache invalidation logic being needed.

---

## 10. Error matrix

| Status | Cause | Body |
| --- | --- | --- |
| 400 | malformed JSON, wrong shape, extra key, unknown script, malformed/tampered session, nonexistent turn, invalid derived text | `{"error":"Invalid voice request."}` (or `"Unknown voice script."` for the legacy unknown-script case) |
| 409 | reconciled turn's content is not eligible for live tutoring | `{"error":"Voice content is not approved for live tutoring."}` |
| 413 | request body exceeds 65,536 bytes | `{"error":"Voice request is too large."}` |
| 503 | `TTS_PROVIDER` unrecognised or unconfigured | `{"error":"Voice service is unavailable."}` |
| 502 | provider call failed or returned non-audio | `{"error":"Voice generation failed."}` |

No response ever carries a stack trace, a provider response body, an API
key, an echoed snapshot, or a raw content id — verified by the existing
secret/leak assertions in `tts-route-fish.test.mjs` and
`tts-transport-isolation.test.mjs`, which still pass unmodified against the
rewritten route.

---

## 11. Import direction / canonical transport

```
voice/API  ->  session  ->  knowledge      (allowed, used by lib/voice/grounded.ts)
session/coach/knowledge  ->  voice          (forbidden)
```

`lib/voice/grounded.ts` imports `lib/session/grounded-contracts.ts`,
`lib/session/grounded-runtime.ts`, and `lib/knowledge/runtime.ts` only.
A static scan (`no session, coach, or knowledge module imports the voice
layer`) walks every `.ts`/`.tsx` file under `lib/session/`, `lib/coach/`, and
`lib/knowledge/` and asserts none imports anything from `lib/voice/`. It
passes.

The Fish transport is untouched: `lib/voice/fish.ts` remains the sole HTTP
call site (`tts-transport-isolation.test.mjs`, 8/8 unmodified passes). The
grounded bridge never imports `lib/voice/fish.ts` directly — it goes through
`lib/voice/provider.ts` exactly as the legacy path always did.

---

## 12. Tests

### New: `tts-route-grounded.test.mjs`

| # | Test | Result |
| --- | --- | --- |
| 1 | legacy contract still works after the bridge is added | pass |
| 2 | client text (`text`/`tts_text`/`coach_text`) rejected | pass |
| 3 | client provider/model/voice/reference/api_key rejected | pass |
| 4 | `scriptId` alongside grounded `mode` rejected | pass |
| 5 | malformed session snapshot rejected | pass |
| 6 | oversized body → 413 before parsing/provider work | pass |
| 7 | nonexistent `turn_number` rejected | pass |
| 8 | 7-way tamper sweep (plan/grounding/ids/tts_text) rejected, 0 provider calls | pass |
| 9 | real M01/A1 → 409, governance proof | pass |
| 10 | `isLiveTutorEligible` rejects blocked same as pending | pass |
| 11 | injected-ineligible (blocked model) → 409, 0 calls | pass |
| 12 | eligibility precedes cache read and provider fetch | pass |
| 13 | no dependency on `live_tutor_enabled` | pass |
| 14 | injected-eligible success: exact `tts_text`, 1 provider call, audio/mpeg | pass |
| 15 | duplicate request → cache hit | pass |
| 16 | cache varies by turn text and by provider | pass |
| 17 | cached audio withheld once eligibility turns false | pass |
| 18 | no session/coach/knowledge → voice import | pass |
| 19 | branch touches no coach/knowledge/session-runtime file but the one permitted export | pass |
| 20 | the added export only delegates, no duplicated validator | pass |

`20/20 pass`.

### Full suite

```
tests 232   pass 232   fail 0   cancelled 0   skipped 0   todo 0
```

### Focused suites named in the brief

| Suite | Tests | Fail |
| --- | --- | --- |
| `tts-route-grounded` | 20 | 0 |
| `tts-route` (legacy) | 4 | 0 |
| `tts-route-fish` | 10 | 0 |
| `tts-provider-selection` | 10 | 0 |
| `tts-transport-isolation` | 8 | 0 |
| `fish-tts-provider` | 12 | 0 |
| `grounded-coach-runtime` | 16 | 0 |
| `grounded-session-orchestration` | 13 | 0 |
| `knowledge-runtime` | 6 | 0 |
| `english-foundations-pack` | 26 | 0 |
| `pedagogical-lesson-composer` | 7 | 0 |
| `voice-security` | 1 | 0 |

---

## 13. Full verification

`node_modules` was reused from the `main` worktree (`C:\najm\Saudi-English`)
after confirming `package.json` and `package-lock.json` are byte-identical
between the two trees (`sha1sum` match on both files). No install, no
network.

| Command | Result |
| --- | --- |
| `node scripts/validate-english-foundations-pack.mjs` | `status: VALID`, exit 0 |
| `npm exec -- tsc --noEmit` | exit 0, no output |
| `npm run lint` | exit 0, no warnings (two unused-import warnings in the new test file were fixed before this run) |
| `npm test` (build + full suite) | 232/232, exit 0 |
| `npm run build` | exit 0, Sites artifact validated |
| `git diff --check` | exit 0 (one CRLF-on-next-touch warning only, no trailing-whitespace/conflict errors) |
| `git status --short` | clean except this stage's own files |

---

## 14. Security

| Check | Result |
| --- | --- |
| No secrets committed | PASS — no key-shaped literal in the diff |
| No real `.env` | PASS — `.env.example` untouched |
| No arbitrary client text | PASS — grounded `text` always comes from `rebuilt.turns[n].coach_response.tts_text` |
| No client provider/model/voice/reference id | PASS — any such key on the grounded contract is a 400 (§3, §10) |
| No cache-before-eligibility | PASS — §9, §12 test 12 |
| No provider-before-eligibility | PASS — §4 step 12, §12 test 12 |
| No snapshot echo | PASS — all error bodies are fixed strings, never include request content |
| No upstream error leak | PASS — unchanged `synthesize()`/`generateSpeech` error mapping from INT-P01/P02 |
| One canonical Fish transport | PASS — `lib/voice/fish.ts` only, §11 |
| No build artifacts committed | PASS — `dist/`, `.next/`, `node_modules/` all untracked in `git status` |
| No `npm install` / network | PASS — `node_modules` copied from an identical sibling worktree |

---

## 15. Governance (unchanged)

```
signed_off            = 0
pending_native_review = 363
blocked               = 21
live_tutor_enabled    = false
```

Verified directly via `getKnowledgeRuntimeSummary().live_tutor_gate` after
this stage's changes (§7, §15 in-code). No `live_tutor_review_status` was
touched. No new `voice_surface_review_status` or competing eligibility field
was introduced — `isLiveTutorEligible` remains the single item-wise policy
(§6).

**Governance note for a later stage:** the current `tts_text` is derived from
`KnowledgeItem`/dialogue spoken surfaces (EXP-08A.2). When native-review
results are applied, an item must not be marked `signed_off` if the spoken
surface it feeds still needs correction — the item-level gate and the
surface-level correctness are two different questions, and only the former is
implemented here. A future dynamic (Live LLM-composed) turn text will need
its own policy for composed/derived text; that is explicitly out of scope for
this stage.

---

## 16. Explicitly not done

- No signoff — no `live_tutor_review_status` was changed, and 0 items are
  `signed_off` after this stage, same as before.
- No Live LLM. `lib/coach/**` is untouched; `executeKnowledgeGroundedCoach`
  remains the deterministic local mock from EXP-06D.
- No STT. `app/api/stt/**` is untouched.
- No UI/microphone work. No page or component was added or modified.
- No real Fish or ElevenLabs call. Every provider test uses an injected fake
  fetcher; the "no Fish or ElevenLabs call escapes to the real network" test
  (`tts-transport-isolation.test.mjs`) still passes unmodified.
- No E2E test. All tests are unit/integration-level against in-process
  handlers with injected dependencies.

---

## Verdict

**READY_FOR_M01_A1_SIGNOFF_INTEGRATION**

This means the grounded dynamic TTS bridge is structurally correct,
tamper-resistant, and item-wise eligibility-gated, ready for a later stage to
wire in real signoff decisions. It does **not** mean live-ready or
E2E-ready, and none of the excluded work in §16 was performed.
