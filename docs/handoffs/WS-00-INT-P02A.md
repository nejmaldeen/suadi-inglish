# WS-00 — INT-P02A — Content Gate Refresh onto EXP-08A.2

**Verdict: READY_FOR_WS00_STRUCTURAL_BASELINE_MERGE**

Structural integration only. No Dynamic TTS, no live LLM, no STT, no provider
calls were implemented or wired in this stage.

---

## 1. Identity

| Field | Value |
| --- | --- |
| Branch | `int/p02a-content-gate-refresh` |
| Worktree | `C:\najm\suadi-inglish-worktrees\int-p02a-content-gate-refresh` |
| Base (INT-P02) | `7886dedd78c4277eeea5678df0461b1aed22237b` |
| Merged (EXP-08A.2) | `dd97dc2dad206e80426cf4d9abcebf1d18c5d4de` |
| Merge-base | `e84f0524dec190813674490efe67873471522cf0` |
| Merge commit | `001fc06ef8c53316b7e86e45779050a076250c77` |
| Last code commit | `4c06fcf3fc74884e62ff24d3568f50a406b2f043` |
| Final SHA | the branch head after the chain below, i.e. this handoff commit (recording it inline would be self-referential) |
| GitHub | `https://github.com/nejmaldeen/suadi-inglish.git` |

The merge-base was computed before any modification and matched the expected
`e84f052` prefix exactly, so the topology precondition held.

### Commit chain (base to HEAD)

```
<this commit> docs(int-p02a): hand off the EXP-08A.2 content gate refresh
4c06fcf test(int-p02a): rebase the isolation baseline onto EXP-08A.2
001fc06 merge(int-p02a): refresh the content gate onto EXP-08A.2 spoken-surface corrections
dd97dc2 docs: add the WS-00 EXP-08A.2 handoff
e8e06dc test: cover EXP-08A.2 spoken-surface and rotation regressions
7dad3c8 fix: ground TTS-safe spoken surfaces and a deterministic turn rotation
c68a651 fix: repair disconnected teacher reply in dialogue-m01-003
3e5db99 docs: add the WS-00 EXP-08A.1 handoff
05dacd0 fix(knowledge): class-wide pre-human-review remediation (EXP-08A.1)
64432ad chore(knowledge): pin an LF newline policy for the pack and its generator
```

`001fc06` has exactly two parents, `7886ded` and `dd97dc2`, confirming a true
`--no-ff` merge. No main merge, no rebase, no cherry-pick, no squash, no force,
no PR.

---

## 2. Conflicts

**None.** The two tracks touch disjoint file sets: EXP-08A.2 owns the knowledge
pack, generator, grounded/knowledge runtime and content tests; INT-P02 owns the
Fish/TTS transport, provider layer, `/api/tts` route and voice tests. The merge
completed under the `ort` strategy with zero conflicted paths and no manual
resolution.

---

## 3. Files

The merge brought in **30 files** from EXP-08A.2 (6796 insertions, 2610
deletions). One further file was changed deliberately afterwards:

| File | Change |
| --- | --- |
| `tests/tts-transport-isolation.test.mjs` | `BASE_SHA` rebased to `dd97dc2` (+ comment) |

Diff of the merged tree against the INT-P02 base, excluding the content/runtime
files that arrived from EXP-08A.2, is exactly one file, the baseline commit.
Nothing else on the voice track moved.

---

## 4. Hash proofs

### EXP-08A.2 arrived intact

Every one of the 30 files EXP-08A.2 touched has a blob in the merged tree that
is **identical** to its blob at `dd97dc2`. Mismatches: **0**.

| File | Blob at HEAD |
| --- | --- |
| `knowledge/domain-packs/english-foundations-v1/dialogues.json` | `0c9d417a6180952b1b09cb08562cd87fd1131613` |
| `knowledge/domain-packs/english-foundations-v1/vocabulary.json` | `f818e6edf7252936100ae905dacc71da0b6ffddb` |
| `knowledge/domain-packs/english-foundations-v1/pronunciation.json` | `2585237f7350111cf899c6e35ecadfef764d41e0` |
| `knowledge/domain-packs/english-foundations-v1/common-errors.json` | `542951e4953d11ad0e7c5905b4c8cffc63c10deb` |
| `knowledge/domain-packs/english-foundations-v1/phrases.json` | `ea3e22107c0626e906752b6e993a25c9657dc8b1` |
| `knowledge/domain-packs/english-foundations-v1/manifest.json` | `6554ee32fa0749b4dc84433cb9be65d3d6466a71` |
| `lib/coach/grounding.ts` | `f7b34229023148b021a1f4ce6ce6d23d3e7afc10` |
| `lib/coach/grounded-runtime.ts` | `a5373069744c53c4413a9298d435e95b36002dd7` |
| `lib/knowledge/runtime.ts` | `d288bd19dbc14cc31839632141b701679307df62` |
| `.gitattributes` | `fe277ad6390a26e969707f3deeea1537fe8af4bc` |

### INT-P02 voice layer survived unchanged

Every file INT-P02 touched is byte-identical to its blob at `7886ded`, with the
single intended exception of the isolation baseline.

| File | Blob at HEAD | vs `7886ded` |
| --- | --- | --- |
| `lib/voice/fish.ts` | `8807dfa19c911bcee18ef13283f59ac0f101afa9` | identical |
| `lib/voice/provider.ts` | `fe39a58eef2e2861f6d7b8862fd3a8f863573533` | identical |
| `app/api/tts/route.ts` | `8dfdf97472f9e084af3648312c0b04e089c4387d` | identical |
| `lib/fish/tts.ts` | `4969d86df075bbd8b6e98cd530c054392e8928c5` | identical |
| `lib/fish/audition.ts` | `260c8b0a46c815369e69af7ce677c08bd010536f` | identical |
| `tests/tts-transport-isolation.test.mjs` | n/a | **changed (baseline only)** |

---

## 5. EXP-08A.2 preservation

| Requirement | Status | Evidence |
| --- | --- | --- |
| `dialogue-m01-003` fixed | PASS | turn 2 `display_text` = `tts_text` = `I do remember. You made a good first impression that day.` |
| `spoken_text` per content type | PASS | `spokenText()` in `lib/coach/grounding.ts` |
| vocabulary TTS via `example_en` | PASS | `type === "vocabulary"` yields `example_en` |
| common-error TTS with no arrow | PASS | `type === "common_errors"` yields `correct`; 0 arrows across 144 audited turns |
| pronunciation with no raw IPA | PASS | `type === "pronunciation"` yields `word`; 0 slash-IPA across 144 turns |
| expressions via example when present | PASS | fallback `example_en ?? expression_en` |
| phrases via `display_text` | PASS | `type === "phrases"` yields `display_text` |
| "Practice turn N" removed from `tts_text` | PASS | no match anywhere in `knowledge/` or `lib/` |
| deterministic 6-slot rotation | PASS | see section 9 |
| dialogue reaches voice within 6 turns | PASS | 24/24 contexts |
| phrase reaches voice when one exists | PASS | 23/23 contexts that have a primary phrase |
| governance unchanged | PASS | see section 7 |

---

## 6. INT-P02 Fish/TTS structural layer

| Invariant | Status | Evidence |
| --- | --- | --- |
| One canonical `postFishTtsAudio` | PASS | single definition, `lib/voice/fish.ts:207` |
| `/v1/tts` literal exactly once | PASS | `FISH_TTS_URL`, `lib/voice/fish.ts:9` |
| One Fish TTS fetch site | PASS | `lib/voice/fish.ts:218` only |
| No dual connector path | PASS | `lib/fish/tts.ts` and `lib/fish/audition.ts` both import and delegate to `postFishTtsAudio` |
| Invalid provider gives 503 before fetch | PASS | route returns 503 on `provider === "invalid"` before cache read and before any call |
| Non-audio 2xx rejected | PASS | Content-Type gate plus empty-body gate in the transport |
| No upstream body leak | PASS | `FishTtsTransportError` carries only a status; `generateFishSpeech` swallows it and throws `FishTtsProviderError` |
| `/api/tts` accepts `{scriptId}` only | PASS | exactly one key required; any extra key is rejected, not ignored |
| No arbitrary text | PASS | text resolved from the fixed `VOICE_SCRIPTS` catalogue |
| No client-chosen voice/model/reference id | PASS | route test "the client cannot choose a voice, reference id, model or provider" |
| No grounded-session-turn TTS yet | PASS | no voice import in `lib/coach/`, `lib/knowledge/`, `app/api/session/`, `app/api/coach/` |

`resolveTtsProvider` fails closed: empty gives the default, unrecognised gives
`"invalid"`. There is no unknown-value fallback.

`app/api/fish/tts/audition/route.ts` does accept a `reference_id`, but it is the
pre-existing EXP-05 audition lab surface, not `/api/tts`. Its blob is identical
at `e84f052`, `7886ded`, `dd97dc2` and `HEAD`, untouched by this stage.

---

## 7. Governance

Unchanged, from both the validator and the runtime gate:

```
signed_off            = 0
pending_native_review = 363
blocked               = 21
live_tutor_enabled    = false
```

`isLiveTutorEligible()` in `lib/knowledge/runtime.ts:87` remains the single
item-wise source of truth (`runtime_status === "approved"` and
`live_tutor_review_status === "signed_off"`). No competing helper was created.
No composed-output eligibility was introduced; that remains INT-P03 scope.

---

## 8. M01 / A1 six-turn spoken output

Module `M01`, level `A1`, seed `M01-A1-default`:

| Turn | Slot | `tts_text` |
| --- | --- | --- |
| 1 | dialogue | `Hello. My name is Amal.` |
| 2 | phrases | `Good morning. I live in Riyadh.` |
| 3 | vocabulary | `I am from Jeddah.` |
| 4 | common_errors | `Nice to meet you.` |
| 5 | pronunciation | `please.` |
| 6 | dialogue | `Nice to meet you, Faisal. Where are you from?` |

- dialogue reached voice: **yes**
- primary phrase present and reached voice: **yes**
- vocabulary contextual, not a bare word: **yes**, turn 3 is a full sentence
- raw IPA: **0**; arrow: **0**; debug wrapper: **0**; blocked content: **0**
- determinism mismatches: **0**

---

## 9. 24-context audit

All 8 modules times 3 CEFR levels = 24 contexts, 6 turns each = **144 turns**.

| Metric | Result |
| --- | --- |
| contexts | 24 |
| dialogue reached voice | **24/24** |
| contexts with a primary phrase | 23/24 |
| phrase reached voice (where one exists) | **23/23** |
| word-only violations | **0** |
| raw IPA | **0** |
| arrow | **0** |
| debug wrappers | **0** |
| excluded / review_required usage | **0** |
| determinism mismatches | **0** |
| grounding validation failures | **0** |

### Deterministic 6-slot rotation

Slot occupancy per turn across the 24 contexts:

```
t1: dialogue-only  24
t2: phrases 23, vocabulary 1
t3: vocabulary 22, common_errors 2
t4: common_errors 23, pronunciation 1
t5: pronunciation 24
t6: dialogue-only  24
```

The rotation is dialogue, phrase, vocabulary, common-error, pronunciation,
dialogue. It degrades deterministically where a context lacks a category: one
context has no primary phrase, so its `t2` falls through to vocabulary and
shifts the following slots by one. Every context still reaches dialogue, and
every context that has a phrase still speaks it, inside 6 turns.

### Note on the pronunciation slot

Turn 5 speaks a single target word (`please.`, `people.`, `three.`). This is the
pronunciation slot behaving as EXP-08A.2 specifies, one clean spoken word with
no raw IPA, and is **not** a word-only violation. Word-only is measured against
the slots that must be contextual (dialogue, phrases, vocabulary, common
errors), where the count is 0.

---

## 10. Isolation baseline

`tests/tts-transport-isolation.test.mjs` `BASE_SHA` moved:

```
- e84f0524dec190813674490efe67873471522cf0   (EXP-08A)
+ dd97dc2dad206e80426cf4d9abcebf1d18c5d4de   (EXP-08A.2)
```

The guard measures the INT-P01 voice contribution as a diff against the content
gate it sits on. With the old base, the EXP-08A.1 and EXP-08A.2 knowledge files
would be swept into that diff and reported as voice-track changes.

Nothing was weakened. The forbidden-path list (`knowledge/`, `lib/knowledge/`,
`app/api/knowledge/`, `app/api/session/`, `app/api/coach/`, `app/page.tsx`,
`package.json`, `package-lock.json`, plus the `english-foundations` pattern),
the mutation guards and the network guards are all unchanged. The change is the
constant and its comment only: 6 insertions, 5 deletions.

---

## 11. Windows / EOL

`.gitattributes` from the EXP-08A.2 line is retained verbatim (blob
`fe277ad6390a26e969707f3deeea1537fe8af4bc`).

Verified on a **fresh clone** with `core.autocrlf=true`:

| Check | Result |
| --- | --- |
| `git status` immediately after checkout | clean |
| `eol=lf` governed files checked out as LF | yes: knowledge pack, `scripts/*.mjs`, `tests/*.mjs`, `lib/knowledge/*.ts`, `docs/handoffs/*.md`, `.gitattributes` |
| ungoverned files under autocrlf | CRLF, as expected |
| **first** `npm test` run | **212/212 pass** |
| `git status` after that first run | **clean** |

The inherited EXP-08A defect (pack JSON arriving as CRLF, the determinism test
failing on the first run of a clean worktree, rewriting the files as LF and
passing only on the second) does not reproduce. No silent change occurred in
any audio or knowledge file.

---

## 12. Tests

Full suite, run in the integration worktree:

```
tests 212   pass 212   fail 0   cancelled 0   skipped 0   todo 0
```

Independently re-run on the fresh `core.autocrlf=true` clone: **212 pass, 0 fail**.

### TTS structural suites

| Suite | Tests | Fail |
| --- | --- | --- |
| `tts-provider-selection` | 10 | 0 |
| `fish-tts-provider` | 12 | 0 |
| `tts-route-fish` | 10 | 0 |
| `tts-route` | 4 | 0 |
| `tts-transport-isolation` | 8 | 0 |
| `fish-audition` | 7 | 0 |
| `fish-tts` | 5 | 0 |
| `fish-routes` | 17 | 0 |
| `fish-secret-history` | 1 | 0 |
| `voice-security` | 1 | 0 |

### Content / grounded suites

| Suite | Tests | Fail |
| --- | --- | --- |
| `english-foundations-pack` | 26 | 0 |
| `grounded-coach-runtime` | 16 | 0 |
| `pedagogical-lesson-composer` | 7 | 0 |
| `knowledge-runtime` | 6 | 0 |

### Full verification (no npm network)

`node_modules` was reused from the EXP-08A.2 worktree after confirming
`package.json` and `package-lock.json` are byte-identical between the two
worktrees. No install was performed.

| Command | Result |
| --- | --- |
| `node scripts/validate-english-foundations-pack.mjs` | status VALID, exit 0 |
| `npm exec -- tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0 |
| `npm test` | 212/212, exit 0 |
| `npm run build` | exit 0, artifact validated |
| `git diff --check` | clean |
| `git status --short` | clean |

---

## 13. Security

| Check | Result |
| --- | --- |
| No secrets | PASS, no key-shaped literal in the merged diff |
| No real `.env` | PASS, only `.env.example`, all secret values blank |
| No unknown fallback | PASS, unrecognised `TTS_PROVIDER` becomes `"invalid"` and returns 503 |
| No arbitrary text | PASS, `/api/tts` resolves text from the fixed script catalogue |
| No client reference id | PASS, `/api/tts` contract is exactly `{scriptId}` |
| No external calls | PASS, network guard suites pass; all fetchers injected |
| No build artifacts committed | PASS, no tracked `dist/`, `.next/`, `out/`, `.wrangler/`, `node_modules/` |

`build/sites-vite-plugin.ts` is build **tooling source**, not generated output.

---

## 14. Acceptance gate

| Gate | Status |
| --- | --- |
| merge-base correct (`e84f052`) | PASS |
| EXP-08A.2 integrated in full | PASS, 30/30 files byte-identical |
| voice structural layer intact | PASS |
| isolation baseline = `dd97dc2` | PASS |
| Windows/EOL first-run clean | PASS |
| governance 0 / 363 / 21 / false | PASS |
| content + grounded + TTS tests pass | PASS |
| full suite / tsc / lint / build pass | PASS |
| no Dynamic TTS implemented | PASS |

**No Dynamic TTS was implemented.** No live LLM, no STT, no provider call, and
no grounded-session-turn audio path was added. The voice layer and the
content/grounded layer remain structurally separate: no module under
`lib/coach/`, `lib/knowledge/`, `app/api/session/` or `app/api/coach/` imports
the voice provider or the Fish transport.

---

## Verdict

**READY_FOR_WS00_STRUCTURAL_BASELINE_MERGE**
