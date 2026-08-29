# WS-00 — INTERNAL-TEST-GATE-01: Narrow M01/A1 Internal Voice Render Gate

**Verdict: `INTERNAL_TEST_GATE_01_READY_FOR_FISH_SMOKE`**

READY here means the gate is implemented, default-off, scope-locked and
provably unreachable from any client — so one monitored real Fish TTS smoke
test can be run later by the founder. It does **not** mean the content is
approved, that native review happened, or that the live tutor is enabled. No
Fish call, no STT, no LLM, and no merge to `main` were part of this stage.

---

## Task definition (recorded before execution)

- **Room:** `WS-00` (integration track `INTERNAL-TEST-GATE-01`)
- **Testable outcome:** a real M01/A1 grounded turn renders audio when, and
  only when, the server-side allowance is explicitly active.
- **Acceptance test:** `tests/internal-test-gate-m01a1.test.mjs` 27/27, full
  suite 279/279, governance counts unchanged.
- **Three failure modes and their preventive checks:**
  1. The gate becomes a second eligibility system → a helper that imports
     nothing, never sees an item id, and static tests forbidding any
     approval-state vocabulary or second eligibility function.
  2. Internal-test bytes leak into production audio → a separate cache
     namespace plus a two-way isolation test.
  3. A client activates the gate → the request contract stays at exactly three
     keys, the flag is read only from the server environment, and a static test
     asserts no request field reaches it.

---

## 1. Identity and isolation

| Field | Value |
| --- | --- |
| Branch | `int/internal-test-gate-01-m01a1` |
| Worktree | `C:\najm\suadi-inglish-worktrees\int-internal-test-gate-01-m01a1` (new, independent) |
| Base branch | `exp/09a-m01a1-followup-alignment` |
| Base SHA | `cc45078ec9a3aff4256ae83cc8846f40b680b988` — matched the expected SHA character for character |
| Final SHA | the branch head after the chain below, i.e. this `docs(int-gate-01)` commit itself (recording it inline would be self-referential) |
| GitHub | `https://github.com/nejmaldeen/suadi-inglish.git` — branch pushed only, no PR, no merge to `main` |

Pre-flight matched exactly: `git rev-parse exp/09a-m01a1-followup-alignment`
returned the expected SHA, neither the branch nor the worktree existed before
this stage created them, and `git status --short` was clean in the new
worktree. `main` was never touched.

### Commit chain (base to HEAD)

```
<this commit>  docs(int-gate-01): hand off the narrow M01/A1 internal test render gate
5bfebde        test(int-gate-01): cover the gate, cache isolation, and governance
3e6e083        feat(int-gate-01): allow a scope-locked M01/A1 internal render in the bridge
3a7980b        feat(int-gate-01): add the scope-locked internal test render gate
cc45078        docs(exp-09a): hand off the M01/A1 follow-up coherence micro-fix   <- base
```

No merge, no rebase, no cherry-pick, no squash, no force.

**Operational note:** the worktree has no independent `node_modules`. It was
linked by a local junction to `C:\najm\Saudi-English\node_modules` after
confirming `package.json` and `package-lock.json` are byte-identical by sha1
between the two trees. **No `npm install`, no network request.**

**Pre-reading completed:** `AGENTS.md`, `README.md`, `docs/PROJECT_STATUS.md`,
`docs/WORKSTREAMS.md`, `docs/ACHIEVEMENT_TRACKER.md`, `docs/DECISIONS.md`,
`docs/handoffs/WS-00-INT-P03.md`, `docs/handoffs/WS-00-EXP-09.md`,
`docs/handoffs/WS-00-EXP-09A.md`,
`docs/reviews/M01_A1_INTERNAL_STYLE_REVIEW.md`, `lib/voice/grounded.ts`,
`app/api/tts/route.ts`, `lib/voice/provider.ts`,
`lib/session/grounded-contracts.ts`, `lib/session/grounded-runtime.ts`,
`lib/knowledge/runtime.ts`, and the existing `tts-route-grounded`,
`saudi-tutor-style-m01a1` and `tts-transport-isolation` suites.

---

## 2. Why this is NOT eligibility

`isLiveTutorEligible()` in `lib/knowledge/runtime.ts` remains the single,
unchanged production truth (D-013). This stage does not read it differently,
wrap it, shadow it, or add a policy beside it.

The distinction, concretely:

| | Live-tutor eligibility | Internal-test render permission |
| --- | --- | --- |
| Question answered | has a native reviewer signed this item's wording off? | may the server render audio internally for this one authorized slice? |
| Decided by | `isLiveTutorEligible(item)`, per item | `isInternalTestRenderAllowed({module_id, cefr_level})`, per scope |
| Input | a `KnowledgeItem` | two plain strings from the reconciled session |
| Default | closed (0 items signed off) | closed (flag absent) |
| Can a client influence it? | no | no |
| Changes `signed_off` / `live_tutor_enabled`? | — | **no** |

The helper is structurally prevented from drifting into an eligibility system:
it imports **nothing at all**, never receives a `KnowledgeItem` or an item id,
and a static test forbids the tokens `KnowledgeItem`, `item_id`,
`getItemById`, `isLiveTutorEligible`, `signed_off`, `live_tutor`,
`pending_native_review`, `runtime_status`, and any occurrence of `eligib*` or
`approv*` in its code. It cannot answer the approval question, and it never
claims to.

The ordering makes the same point at runtime: canonical eligibility is
evaluated **first and unchanged**. When it passes, the gate is not consulted at
all. The gate can only ever convert a 409 into an internal render — it can
never make an eligible item ineligible, nor mark anything as approved.

---

## 3. Exact gate semantics

### The flag

```
INTERNAL_TEST_GATE=M01-A1     # the only value that opens the gate
```

Compared **verbatim** — no trimming, no case folding, no truthiness coercion.
Deliberately not a boolean: a generic `true` would authorize all 24
module/level combinations at once, so the flag carries the scope it grants.

OFF for: missing, `""`, `" "`, `true`, `TRUE`, `1`, `yes`, `on`, `enabled`,
`M01`, `A1`, `M01-A2`, `M02-A1`, `M01_A1`, `m01-a1`, `"M01-A1 "`, `" M01-A1"`,
`M01-A1,M02-A2`, `*`, `all`, and every other value. All 19 spellings are
asserted in the suite.

A trailing space therefore fails closed (a 409, not a render). That is the
intended trade: this flag grants a permission, so an approximate match must
never be treated as authorization.

### The decision, at the narrowest point

Implemented in `lib/voice/grounded.ts`, **after** shape validation, snapshot
parsing, server reconciliation, turn lookup, server-derived `tts_text`, used
target/support id collection and canonical item eligibility — and **before**
any cache read or provider fetch.

```
A) evaluate canonical eligibility exactly as before
B) all used ids eligible   -> production path unchanged; the gate is never consulted
C) any used id ineligible  -> 409 as today,
                              EXCEPT when INTERNAL_TEST_GATE === "M01-A1"
                              AND rebuilt.module_id === "M01"
                              AND rebuilt.cefr_level === "A1"
```

`rebuilt` is the **server's own reconciliation**, never the client's claim. A
snapshot relabelled as M01/A1 fails the `canonicalJson` equality check inside
`reconcileSessionSnapshot` and returns 400 before the allowance is reached —
proven, not asserted (§7, test 4).

---

## 4. Cache isolation (hard requirement)

| Path | Cache identity |
| --- | --- |
| Production-eligible | `grounded:<plan_id>:turn:<n>` |
| Internal-test render | `internal-test:grounded:<plan_id>:turn:<n>` |

Both feed the unchanged `buildVoiceCacheKey(identity, text, provider,
environment)`, so the namespace is part of every key.

Proven both directions:

- **Gate ON, then OFF, same cache, same request** → the second request is
  `409` with zero new provider calls, and the previously generated
  internal-test bytes are never read or served. The eligibility verdict is
  reached before the cache is ever consulted, so there is no stale-permission
  window and no invalidation logic to get wrong.
- **Production identity ≠ internal identity** → asserted directly against
  `buildVoiceCacheKey` for both, and a production-eligible render is shown to
  store nothing under the `internal-test:` namespace.

---

## 5. Response provenance

| Response | Headers |
| --- | --- |
| Internal-test render | `Content-Type: audio/mpeg`, `Cache-Control: no-store`, **`X-Internal-Test-Render: 1`** |
| Production grounded render | `Content-Type: audio/mpeg`, `Cache-Control: no-store` — no marker |
| Legacy `{scriptId}` render | `Content-Type: audio/mpeg`, `Cache-Control: no-store` — no marker |

`Cache-Control: no-store` already applied to every voice response before this
stage and is preserved for all of them. The marker is carried on cache hits as
well as fresh renders, so a replayed internal render is still labelled.

No response body or header exposes the environment value, the flag name, the
authorized scope string, or any approval-state internal — asserted by scanning
the full header set of a real internal render.

---

## 6. Request contract — unchanged and still closed

```json
{ "mode": "grounded-session-turn", "session": { }, "turn_number": 1 }
```

Exactly three keys. Rejected with `400 {"error":"Invalid voice request."}`,
never merged and never ignored: `internal_test`, `INTERNAL_TEST_GATE`,
`preview`, `override`, `allow`, `skipEligibility`, `text`, `tts_text`,
`scriptId` — each tested individually **with the gate open**, so none of them
can activate or influence it.

The spoken text still comes only from
`rebuilt.turn.coach_response.tts_text`. No client free text exists on any path.

A static test asserts the route and the bridge never read an internal-test hint
off the request record, that no `skipEligibility` field exists anywhere on the
path, that `GROUNDED_TTS_REQUEST_KEYS` is still exactly
`["mode", "session", "turn_number"]`, and that the route hands the resolver the
environment it read rather than the request.

---

## 7. Tests

### New: `tests/internal-test-gate-m01a1.test.mjs` — 27/27

No test in this file injects `itemEligibility`. Every handler runs against the
**real, closed** live-tutor gate, so every 200 observed came from the
internal-test allowance alone and not from a stubbed policy. Every handler uses
an injected fetcher.

| # | Test | Result |
| --- | --- | --- |
| 1 | gate missing → all six real M01/A1 rounds 409, zero provider calls | pass |
| 2 | 19 non-authorized flag spellings → 409, zero provider calls | pass |
| 3 | helper unit: fails closed on value and on scope | pass |
| 4 | gate ON + M02/A1, M01/A2, M02/A2, M03/B1 (6 rounds each) → 409 | pass |
| 5 | gate ON + snapshot relabelled to M01/A1 → 400 before the allowance | pass |
| 6 | gate ON + tampered `tts_text` → 400, never spoken | pass |
| 7 | gate ON + real M01/A1 rounds 1–6 → 200, provider input == server `tts_text`, exactly one call per round | pass |
| 8 | internal render carries `X-Internal-Test-Render: 1` + `no-store`, leaks no internals | pass |
| 9 | cached internal render keeps its marker on the cache hit | pass |
| 10 | gate ON then OFF, same cache → 409, internal-test bytes never served | pass |
| 11 | internal cache identity ≠ production identity, verified against `buildVoiceCacheKey` | pass |
| 12 | production-eligible render carries no marker and no internal namespace | pass |
| 13 | 10 extra client keys (incl. `internal_test`, `preview`, `override`) → 400 with the gate open | pass |
| 14 | legacy `{scriptId}` unchanged with the gate open, and never marked internal | pass |
| 15 | open gate does not weaken the fail-closed `TTS_PROVIDER` check (503) | pass |
| 16 | governance summary exactly `0 / 363 / 21 / false` | pass |
| 17 | `isLiveTutorEligible()` false for every item a real M01/A1 session speaks | pass |
| 18 | `createLessonContext("M01","A1").live_tutor_eligible_item_ids` is `[]` | pass |
| 19 | the six EXP-09A spoken surfaces byte-for-byte unchanged | pass |
| 20 | EXP-09 Arabic surfaces + EXP-09A follow-up alignment unchanged | pass |
| 21 | helper imports no knowledge or session module (imports nothing at all) | pass |
| 22 | helper references no item id or approval state | pass |
| 23 | no competing production eligibility function in the voice layer | pass |
| 24 | INT-P03 item-wise guard extended to the new helper | pass |
| 25 | no client-controlled path can reach the flag | pass |
| 26 | this suite opens no raw network client | pass |
| 27 | branch isolation: no content pack, knowledge, coach or session file touched | pass |

Test 26 assembles its patterns at runtime (the idiom already used by
`tts-transport-isolation.test.mjs`) so the scanner cannot match its own source
and pass vacuously. It was verified to actually detect `undici`, `node:https`,
`node:net`, `new WebSocket`, `api.elevenlabs.io` and `api.fish.audio`, while
not firing on `node:test`.

### Full suite

```
tests 279   pass 279   fail 0   cancelled 0   skipped 0   todo 0
```

(252 before this stage + 27 new.)

### Focused suites

| Suite | Tests | Fail |
| --- | --- | --- |
| `internal-test-gate-m01a1` | 27 | 0 |
| `tts-route-grounded` (INT-P03 tamper resistance) | 20 | 0 |
| `saudi-tutor-style-m01a1` (EXP-09 / EXP-09A) | 20 | 0 |
| `tts-route` (legacy) | 4 | 0 |
| `tts-route-fish` | 10 | 0 |
| `tts-provider-selection` | 10 | 0 |
| `tts-transport-isolation` | 8 | 0 |
| `grounded-session-orchestration` | 13 | 0 |
| `grounded-coach-runtime` | 16 | 0 |
| `knowledge-runtime` | 6 | 0 |
| `english-foundations-pack` | 26 | 0 |
| `voice-security` | 1 | 0 |

The pre-existing P03 tamper-resistance tests and the EXP-09/EXP-09A surface
tests pass **unmodified** in substance — the only edit to an existing test file
is the range pin described in §9.

---

## 8. Governance — unchanged

```
signed_off            = 0
pending_native_review = 363
blocked               = 21
live_tutor_enabled    = false
item_count            = 384   (validator status: VALID)
```

- No item was set `signed_off`. No `live_tutor_review_status` was touched.
- `live_tutor_enabled` was not changed and is never read on this path — the
  INT-P03 item-wise guard now covers the new helper too.
- No competing eligibility helper or policy was created (D-013 upheld).
- No client-controlled bypass field, no `skipEligibility`, no arbitrary client
  TTS text, no change to the grounded request contract.
- Nothing under `knowledge/**` or `lib/knowledge/**` was modified — enforced by
  the branch isolation test.
- A real M01/A1 grounded voice request **with the gate absent** still returns
  `409 {"error":"Voice content is not approved for live tutoring."}` with zero
  provider calls, for all six rounds.

D-014 already states that internal or runtime preview is not live-tutor
eligibility. This stage is the first implementation of that principle in code.

---

## 9. EXP-09 / EXP-09A isolation range

`tests/saudi-tutor-style-m01a1.test.mjs` contained
`git diff --name-only <EXP09A base>` — a historical base against the **current
working tree**. That is correct only while EXP-09A is the branch tip. On this
branch, the first descendant, it measured EXP-09A *plus* this stage's own
changes and reported `lib/voice/` as an EXP-09A violation: a false failure, and
exactly the historical-range bug class §9 of the brief anticipates.

Fixed by pinning both ends to the closed range
`bafccdb..cc45078` (`EXP09_HEAD_SHA..EXP09A_HEAD_SHA`) — the same fix EXP-09
applied to `tests/tts-route-grounded.test.mjs` and EXP-09A applied to the
EXP-09 check in this same file. The EXP-09A guarantee now measures EXP-09A as a
finished unit and is permanently true rather than true-only-right-now.

**Nothing was weakened.** `FORBIDDEN_PREFIXES` is unchanged, the allowed-scope
list (`lib/coach/`, `tests/`, `docs/`) is unchanged, and every assertion is
unchanged. Only the diff range moved.

`tests/tts-transport-isolation.test.mjs` has the same open-range pattern for
INT-P01, but its forbidden list does not include `lib/voice/` or
`app/api/tts/`, so it did not fail here and was **not touched**. It remains
logged as WS-05 technical debt, as EXP-09 and EXP-09A recorded.

The INT-P03 range check in `tests/tts-route-grounded.test.mjs` was already
pinned to a closed range and needed no change.

---

## 10. Files changed

| File | Change |
| --- | --- |
| `lib/voice/internal-test-gate.ts` | **New**, 71 lines. The isolated helper: `isInternalTestRenderAllowed()`, `internalTestCacheIdentity()`, the flag key and value constants, the cache namespace. Imports nothing. |
| `lib/voice/grounded.ts` | +58/−7. Canonical eligibility unchanged; one narrow post-verdict exception; `ResolvedGroundedTts` gains `internalTestRender`; the resolver takes an options object instead of a bare eligibility argument. |
| `app/api/tts/route.ts` | +37/−15. Grounded branch reads the server environment and passes it to the resolver; `synthesize()` takes a resolved environment plus an internal-render flag; `audioResponse()` adds the provenance header. Legacy branch behaviour and ordering unchanged. |
| `lib/voice/provider.ts` | +5/−1. `VoiceEnvironment` intersected with `InternalTestGateEnvironment`, so the flag key is declared once. |
| `.env.example` | +1: `INTERNAL_TEST_GATE=` (name only, no value). |
| `tests/internal-test-gate-m01a1.test.mjs` | **New**, 597 lines, 27 tests. |
| `tests/saudi-tutor-style-m01a1.test.mjs` | +14/−2: `EXP09A_HEAD_SHA` added, EXP-09A isolation range pinned (§9). |
| `docs/handoffs/WS-00-INTERNAL-TEST-GATE-01.md` | **New** — this handoff. |

```
7 files changed, 783 insertions(+), 25 deletions(-)   (before this handoff commit)
```

**Not touched:** `knowledge/**`, `lib/knowledge/**`, `lib/coach/**`,
`lib/session/**`, `lib/fish/**`, `lib/speech/**`, `app/api/coach/**`,
`app/api/session/**`, `app/api/knowledge/**`, `app/api/stt/**`, `app/page.tsx`,
`scripts/**`, `package.json`, `package-lock.json`, `tsconfig.json`,
`.gitattributes` — enforced by the branch isolation test.

### Files requested outside this room's ownership

| File | Request | Reason |
| --- | --- | --- |
| `.env.example` | **WS-00 approval required per D-004** | Shared config. One added variable name with no value; no secret, and the file stays safe to publish. The brief mandates the name and the empty value. |
| `lib/voice/**`, `app/api/tts/**` | Later WS-00 acknowledgement | Classified "structural layer owned by WS-00 until explicitly assigned"; modified under the written `INTERNAL-TEST-GATE-01` assignment, same pattern as INT-P03. |
| `tests/saudi-tutor-style-m01a1.test.mjs` | Acknowledgement of the range pin | The edit pins both ends of a `git diff`; it does not weaken the forbidden path list (§9). |

---

## 11. Full verification

| Command | Result |
| --- | --- |
| `node scripts/validate-english-foundations-pack.mjs` | `status: VALID`, 384 items, exit 0 |
| `npm exec -- tsc --noEmit` | exit 0, no output |
| `npm run lint` | exit 0, no warnings |
| `npm test` (build + suite) | **279/279**, exit 0 |
| `npm run build` | exit 0, Sites artifact validated |
| `git diff --check` | exit 0 (CRLF-on-next-touch warnings only, no whitespace or conflict errors) |
| `git status --short` | clean after commit |

**No live Fish call. No live provider call of any kind.** Every voice test
injects a fetcher; `no Fish or ElevenLabs call escapes to the real network`
passes unmodified.

---

## 12. Proposed D-015 for WS-00 to adopt centrally

`docs/DECISIONS.md` is owned exclusively by `WS-00` (D-001), so it was **not
edited** here. The requested central addition:

> `D-015` — Internal-test rendering permission is separate from live-tutor
> eligibility. It does not change `signed_off`, `live_tutor_review_status`,
> `live_tutor_enabled`, or `isLiveTutorEligible()`. It is server-side,
> default-off, and scope-locked to the explicitly authorized internal slice.

Suggested rationale and impact columns, in the register's style:

- **Reason:** the ability to render a path internally is an operational
  question; whether a native speaker approved the wording is a content
  question. Conflating them would let an internal convenience quietly become a
  content claim.
- **Impact:** an internal-test path must be default-off, server-side,
  scope-locked, cache-isolated and marked in its response; it never touches the
  gate counters, and it never becomes a second eligibility policy.

This extends D-013 (single eligibility truth) and D-014 (preview is not
eligibility) rather than replacing either.

---

## 13. How the founder runs the smoke test later

Not performed in this stage. When WS-00 authorizes it:

1. Set `INTERNAL_TEST_GATE=M01-A1` in `.env.local` **only** (never committed),
   together with the Fish provider variables.
2. Post a real grounded request for an M01/A1 turn.
3. Confirm the response carries `X-Internal-Test-Render: 1`.
4. Remove `INTERNAL_TEST_GATE` afterwards; the very next request returns 409
   again, and the internal-test audio is not reachable through any production
   path.

---

## 14. Explicitly not done

- **No Fish or ElevenLabs call.** No live provider request left the process.
- **No merge to `main`, no PR.** Branch pushed only.
- **No STT, no LLM, no Fish Agent, no UI work.** `app/page.tsx` untouched.
- **No signoff.** `signed_off` is still 0; no `live_tutor_review_status`
  changed; no claim of human review.
- **No change to `live_tutor_enabled` or `live_tutor_review_status`.**
- **No competing eligibility helper**, no `skipEligibility`, no
  client-controlled bypass field, no grounded contract change.
- **No content or style work.** The six TTS texts, the EXP-09 Arabic surfaces
  and the EXP-09A follow-up alignment are byte-for-byte unchanged and guarded.
- **No knowledge-pack governance change.** `knowledge/**` untouched.
- **No generic feature-flag framework.** One environment value, one helper.
- **No weakening of any forbidden-path list.** Only a diff range was pinned.
- **No fix to `tests/tts-transport-isolation.test.mjs`.** It did not fail here;
  it remains WS-05 debt.

---

## 15. Value and residual risk

The founder can now perform exactly one monitored internal voice test of the
M01/A1 slice without any content being marked approved and without production
eligibility moving at all. The permission is default-off, server-only,
scope-locked to one module/level, isolated in cache, and marked in its
response.

Residual risk to note for WS-00: the allowance is a *real* permission. While
`INTERNAL_TEST_GATE=M01-A1` is set on a server, any well-formed M01/A1 grounded
request that reconciles cleanly will render audio and bill the provider. It is
intended for a local `.env.local` during a supervised test, not for a deployed
environment. The `X-Internal-Test-Render: 1` marker exists so that an internal
render is always identifiable if one is ever seen where it should not be.

---

## Delivery checklist

- [x] One closable task.
- [x] Visible, testable outcome: a scope-locked internal render gate, default off.
- [x] Acceptance test passed with its real result: 27/27 and 279/279.
- [x] Reviewable evidence: gate semantics, cache identities, header table, per-suite results.
- [x] No secrets, no local files, no build output committed.
- [x] Changes within scope; out-of-ownership requests logged in §10.
- [x] Value and what was left undone stated plainly.
- [x] Worktree and branch state documented.

**Next step:** `WS-00` review, then — on the founder's authorization — the
single monitored Fish TTS smoke test, and adoption of D-015 centrally.
