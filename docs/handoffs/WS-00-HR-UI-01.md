# WS-00 — HR-UI-01 — M01/A1 Offline Human Review Console

**Verdict: REVIEW_CONSOLE_READY_FOR_HUMAN_USE**

READY means only that there is now an easy page we can send to a human English
reviewer. It does **not** mean the content is approved, `signed_off`, live-ready,
or voice-tested.

Internal tool only. No Dynamic TTS, live LLM, STT, Fish, ElevenLabs, browser
speech, provider call, or repo sign-off was implemented or wired.

---

## 1. Identity

| Field | Value |
| --- | --- |
| Room | WS-00 (workstream tooling) |
| Branch | `tool/hr-ui01-m01-a1-review-console` |
| Worktree | `C:\najm\suadi-inglish-worktrees\tool-hr-ui01-m01-a1-review-console` |
| Base | `9325f1ff4a80bc3b134005967ee055c7db6b00ee` (`int/p03-grounded-dynamic-tts-bridge`, `INT_P03_SECURITY_QA_PASS`) |
| Final SHA | this handoff commit (recording it inline would be self-referential) |
| GitHub | `https://github.com/nejmaldeen/suadi-inglish.git` |

### Commit chain (base to HEAD)

```
<this commit>  docs(hr-ui01): hand off the M01/A1 offline human-review console  (amended with the chain)
c036e2f  tool(hr-ui01): nudge pronunciation "needs framing/drill" toward Needs change
5ad558d  docs(hr-ui01): hand off the M01/A1 offline human-review console
764f2a3  chore(hr-ui01): pin LF for the human-review tool tree
cd879e1  tool(hr-ui01): offline M01/A1 human-review console
9325f1f  docs(int-p03): hand off the grounded dynamic TTS bridge   (base)
```

No branch or worktree of this name existed beforehand. Created with
`git worktree add -b` from the exact base SHA. No `main` change, no
merge / rebase / cherry-pick / squash / force, no PR.

`node_modules` in the worktree is a Windows junction to the identical-commit
`int-p03` worktree's install — no `npm install`, no network, no new dependency.
It is git-ignored and not part of the branch.

---

## 2. What was built, in plain language

A single web page, `M01-A1-HUMAN-REVIEW-CONSOLE.html`, that a non-technical
reviewer opens by double-clicking it in Windows. It shows the M01/A1 lesson the
way a learner would meet it — the spoken tutor lines, the follow-up questions,
the words, phrases, corrections and pronunciation drills — and asks the reviewer
to judge each one for natural American English and beginner (A1) fitness. The
reviewer's answers are saved in the browser as they go and exported as one JSON
file at the end. The page talks to nothing and changes nothing.

The page is produced by a small generator that reads this branch's real content
and deterministic runtime, checks the slice has not drifted, and bakes the
result into the HTML. There is no hand-maintained data snapshot that could rot
silently.

---

## 3. Files

All new. Nothing existing was modified — the INT-P01 and INT-P03 isolation
tests ("changes no content, knowledge or session file") still pass.

| File | Role |
| --- | --- |
| `tools/human-review/m01-a1/lib/collect-model.mjs` | Read-only. Imports `lib/knowledge/pedagogy.ts`, `lib/coach/grounding.ts`, `lib/coach/grounded-runtime.ts`, `lib/session/grounded-runtime.ts`, `lib/knowledge/runtime.ts`; builds the reviewer model; throws on any drift from the frozen slice. |
| `tools/human-review/m01-a1/console-shell.html` | The UI — structure, inline CSS, inline classic-script app — with one `__HR_REVIEW_DATA__` placeholder. |
| `tools/human-review/m01-a1/generate-console.mjs` | Inlines the model, runs a build-time no-network self-check, writes the in-repo + external copies; `--check` mode fails on a stale committed file. |
| `tools/human-review/m01-a1/M01-A1-HUMAN-REVIEW-CONSOLE.html` | Committed build output (~97 KB, self-contained). |
| `tools/human-review/m01-a1/lib/browser-smoke.mjs` | Optional headless-Chrome end-to-end check (not in `npm test`). |
| `tools/human-review/m01-a1/README.md` | Tool documentation. |
| `tests/human-review-console.test.mjs` | 19 static + pure checks; runs inside `npm test`. |
| `docs/handoffs/WS-00-HR-UI-01.md` | This handoff. |

---

## 4. Architecture & why offline single HTML

```
lib/*.ts runtime  ──►  collect-model.mjs  ──►  model (JSON, verified)
                                                    │
console-shell.html  ──────────────────────────►  generate-console.mjs
   (structure+CSS+JS,                                │  inline model, assert offline
    1 placeholder)                                   ▼
                              M01-A1-HUMAN-REVIEW-CONSOLE.html  (in-repo + external copy)
```

The brief requires a file the reviewer can run by double-click with no dev
server, backend, database, login, internet, CDN, external font, or library, and
that can be emailed as one attachment. A single self-contained HTML file with
inlined CSS, a classic (non-module) `<script>`, and the review data in an inline
`application/json` block is the only shape that satisfies all of that under
`file://`. ES modules and `fetch` do not work from `file://`; both are absent.

The generator is allowed to be multi-file inside the repo; only the shipped
artifact must be single-file.

---

## 5. Data provenance

| Fact | Value | How it is guaranteed |
| --- | --- | --- |
| Source branch | `int/p03-grounded-dynamic-tts-bridge` | constant + test |
| Source SHA | `9325f1ff4a80bc3b134005967ee055c7db6b00ee` | `EXPECTED_SOURCE_SHA` constant, embedded in the HTML and every export; generator warns if `git HEAD` differs |
| Plan | `lesson-M01-A1-9f8a2508` (seed `M01-A1-default`) | asserted against the live plan |
| Closure | **17 KnowledgeItems**, no drift | `collect-model.mjs` compares the live `primary_target_item_ids` to the brief list and throws on mismatch; `supporting_review` is empty |
| Generated surfaces | **14** | 6 spoken outputs + 4 follow-up questions + 2 correction surfaces + 2 pronunciation surfaces |
| Six spoken outputs | `Hello. My name is Amal.` / `Good morning. I live in Riyadh.` / `I am from Jeddah.` / `Nice to meet you.` / `please.` / `Nice to meet you, Faisal. Where are you from?` | asserted byte-for-byte against a fresh seeded six-turn session run through `executeGroundedSessionAction` |

Closure counts: vocabulary 8, phrases 4, dialogue 1, common errors 2,
pronunciation 2, expressions 0 → 17.

Review-unit total shown as progress: **31** = 17 KnowledgeItems + 14 generated
surfaces. Special-attention questions (5) are recorded separately.

`HR-P02` packet (`…\HR-P02\M01-A1-HUMAN-REVIEW-PACKET-FINAL.json`, source
`dd97dc2`) was used only as a cross-check reference. The console runtime does not
depend on it, and where it disagreed with this branch the branch won (e.g. the
packet lists 4 special questions; the brief also asks for Q5, which is present
here because "Which country are you from?", "Could you spell that, please?" and
the question-ending final turn are all still live on this branch).

---

## 6. Reviewer journey

1. **Intro + profile.** "You are reviewing the learner experience, not the
   code." + five plain bullets. Reviewer name (required), role (optional), and
   "Can you review Arabic translations accurately? Yes / No". Choosing **No**
   makes the Arabic-accuracy questions optional and records
   `NOT_QUALIFIED_TO_REVIEW_ARABIC`; the English review still completes.
2. **A · Experience.** The seeded session as a chat (tutor bubbles + "Learner
   response happens here" placeholders — no invented learner lines). Then each of
   the 6 spoken outputs, the 4 follow-up questions (with a "Please check
   naturalness" badge, and the literal `…from?"?` shown un-corrected), the 2
   spoken correction surfaces, and the 2 spoken pronunciation surfaces — each a
   review card with the big surface text, a short Arabic on-screen line where one
   legally exists, and the three decision buttons.
3. **B · Content.** Tabs: Dialogue · Words · Useful phrases · Corrections ·
   Pronunciation (human names only — no `VocabularyItem`, `content_type`, etc.).
   Word cards carry the three advisory sub-questions from the brief; corrections
   carry four; pronunciation carries one. Sub-questions never flip the overall
   decision. The dialogue is one chat with optional per-line notes and one
   overall decision.
4. **C · Special attention.** Q1 dialogue logic (Jeddah/Riyadh exchange,
   PASS NATURAL / NEEDS REWRITE), Q2 afternoon/evening Arabic examples (with
   "Not qualified to judge Arabic"), Q3 bare-word `please.` framing, Q4
   double-question-mark follow-up, Q5 three further naturalness prompts. Framed
   as "not assumed to be a mistake".
5. **D · Summary & export.** Live counts, the overall slice decision
   (`READY_AS_WRITTEN` / `READY_AFTER_LISTED_EDITS` / `NOT_READY`, not
   pre-filled), the export buttons, import, and reset.

Progress strip (`X / 31 completed`, remaining / needs-change / do-not-use) and a
sticky footer (Previous · Next · Jump to unresolved · filter All/Unreviewed/
Needs change/Do not use). Keyboard `1` / `2` / `3` set the decision on the card
at screen centre. None of the navigation is required to finish.

---

## 7. What the reviewer sees vs. what stays hidden

Visible: the English the learner hears or reads, the Arabic on-screen line and
Arabic translations/examples/explanations, plain-language questions, decision
buttons.

Hidden behind a per-card "Technical details" `<details>` (closed; the review can
be completed without ever opening one): review-unit key, surface/item ID, source
IDs, turn number, IPA / ARPAbet / drill, evidence status, the source SHA. No
SHA, ID, runtime term, `tts_text`, `KnowledgeItem`, `grounding`, JSON, or Git
appears in the main flow.

---

## 8. Decision mapping

| Button | Stored |
| --- | --- |
| Looks good | `SIGNED_OFF` |
| Needs change | `NEEDS_EDIT` |
| Do not use | `BLOCKED` |

`NEEDS_EDIT` requires the "How would you rewrite it?" field (the "Why?" field is
optional). `BLOCKED` requires the reviewer note. The pronunciation sub-question
answers "Needs better framing" / "Needs a better drill" are advisory; the card's
own decision still uses the three-value vocabulary.

"Export" only enables when: reviewer name present · all 31 units have a valid
decision (with the required rewrite/note) · all special-attention answers given ·
overall slice decision chosen.

---

## 9. localStorage / resume

- Key: `hr-ui01:M01:A1:<sha12>:<console_version>` — versioned by module, level,
  source SHA prefix, and console version, so a different slice or a rebuilt
  console never collides with old answers.
- Every change is debounced-saved. Reopening the file restores the profile,
  every decision, sub-question, dialogue note, special answer and the overall
  decision, and drops the reviewer straight back into the tabs.
- All reads/writes are wrapped in `try/catch`; the page still works if storage
  is unavailable (private mode, blocked file:// storage).
- "Reset review" clears the key after a confirm. It cannot touch the repo.

---

## 10. Export schema

`M01-A1-HUMAN-REVIEW-RESULTS.json` (primary, always) and
`M01-A1-HUMAN-REVIEW-SUMMARY.md` (optional readable digest).

```jsonc
{
  "schema_version": "hr-ui01-human-review-results-v1",
  "console_version": "HR-UI-01.1",
  "model_schema_version": "hr-ui01-review-model-v1",
  "exported_at": "<iso>",
  "source_branch": "int/p03-grounded-dynamic-tts-bridge",
  "source_sha": "9325f1ff4a80bc3b134005967ee055c7db6b00ee",
  "module": "M01", "level": "A1",
  "session_seed": "M01-A1-default",
  "plan_id": "lesson-M01-A1-9f8a2508",
  "grounding_id": "grounding-lesson-M01-A1-9f8a2508",
  "decision_mapping": { "Looks good": "SIGNED_OFF", "Needs change": "NEEDS_EDIT", "Do not use": "BLOCKED" },
  "reviewer": { "name": "...", "role": "...", "can_review_arabic": true },
  "knowledge_item_reviews": [
    { "review_unit_key": "KI-VOCAB-M01-013", "technical_key": "vocab-m01-013", "kind": "knowledge_item",
      "decision": "NEEDS_EDIT", "suggested_rewrite": "...", "why": "...",
      "sub_questions": { "natural": "...", "a1": "...", "arabic": "NOT_QUALIFIED_TO_REVIEW_ARABIC" } }
  ],
  "generated_surface_reviews": [
    { "review_unit_key": "SURF-TTS-T5", "technical_key": "TTS-T5", "kind": "generated_surface", "decision": "SIGNED_OFF" }
  ],
  "special_attention_reviews": [ { "question_key": "Q2-AFTERNOON-EVENING-AR", "answer_kind": "arabic_examples", "entries": { "afternoon": "...", "evening": "..." }, "arabic_status": "NOT_QUALIFIED_TO_REVIEW_ARABIC" } ],
  "dialogue_line_notes": [ { "line_index": 4, "text": "I'm from Jeddah, but I live in Riyadh now.", "note": "..." } ],
  "summary": { "review_units_total": 31, "looks_good": 0, "needs_change": 0, "do_not_use": 0,
               "content_items_reviewed": 17, "experience_surfaces_reviewed": 14, "special_attention_questions": 5 },
  "overall_slice_decision": "READY_AFTER_LISTED_EDITS"
}
```

Technical IDs (`technical_key`, item IDs, `plan_id`, `grounding_id`, `source_sha`)
are always in the export so each decision links back to the repo — they are just
not shown to the reviewer unless they open a "Technical details" panel.

**Import / resume.** The Summary tab imports a previous results file. It
validates `schema_version` (must start `hr-ui01`) and `source_sha`; a mismatched
SHA is refused with a visible warning and an explicit "Import anyway" button, not
applied silently.

---

## 11. Accessibility

Semantic `<button>` / `role="tab"` / `role="tabpanel"` / `role="radiogroup"`;
`aria-selected`, `aria-pressed`, `aria-controls`, `aria-live` on the decision
state and progress bar; visible `:focus-visible` outline; a skip link; labels on
every input; decisions carry an icon + word + colour (never colour alone);
`dir="rtl" lang="ar"` on Arabic blocks only; a `prefers-color-scheme: dark`
palette; a print stylesheet. Target ≥ 44px on the decision buttons.

---

## 12. Tests

`npm test` → **251 pass / 0 fail** (was 232 before this branch; +19 from
`tests/human-review-console.test.mjs`). Also green: `npm exec -- tsc --noEmit`,
`npm run lint` (0 errors, 0 warnings), `npm run build`, `git diff --check`.

The new suite covers: frozen source SHA + console version; 17-item closure with
no drift; the six spoken outputs verbatim from the runtime; 14 generated
surfaces; the single double-question-mark follow-up shown un-corrected; unique
stable technical keys on every unit; no pre-filled decision anywhere; the
`Looks good→SIGNED_OFF / Needs change→NEEDS_EDIT / Do not use→BLOCKED` mapping;
`NEEDS_EDIT` needs a rewrite and `BLOCKED` needs a note; the four finish gates;
export keeps the technical IDs; Arabic tagged RTL and English not; no
network / CDN / external asset / ES module / web font; no audio / speech / mic /
provider code; the generator and collector never write into product directories
and the collector mutates no governance field; the committed HTML equals a fresh
build; the embedded model round-trips a fresh collection; runs under `file://`
assumptions.

Browser end-to-end (`node tools/human-review/m01-a1/lib/browser-smoke.mjs`,
headless Chrome): profile gate → 31 decisions incl. `NEEDS_EDIT`+rewrite and
`BLOCKED`+note → 5 special questions → finish gating (overall decision blocks
until chosen) → export payload shape (17 + 14 + 5, source SHA, plan ID, technical
IDs, Arabic-not-qualified) → Markdown export → `localStorage` populated → reopen
the file and every answer is restored. **PASS.**

---

## 13. User Acceptance Smoke

Ran the brief's §37 scenario in a real browser: open → enter name → choose
cannot review Arabic → approve an item → mark one Needs change + rewrite → mark
one Blocked + note → close and reopen (localStorage restored) → complete the
rest with scratch data → export JSON → JSON re-links every decision to the
correct `technical_key` → Reset review → repo unchanged (`git status` clean apart
from the new tool/test/handoff files). Test decisions were scratch only and are
not a real human review.

---

## 14. No network / no providers

Build-time `assertOffline()` in `generate-console.mjs` and a test both reject:
external `<link>`/`<script>`/`<img>`, `<iframe>`/`<embed>`/`<object>`,
`@import`, remote `url()`, `fetch(`, `XMLHttpRequest`, `WebSocket`,
`EventSource`, `sendBeacon`, dynamic `import()`, `type="module"`, `@font-face`,
CDN hosts, and `speechSynthesis` / `AudioContext` / `new Audio` / `getUserMedia`
/ `MediaRecorder` / any provider name. Source URLs are dropped from the model so
no `http(s)` literal ships. Fonts are the system stack only.

The page states, where relevant: "Actual product voice rendering will be
reviewed separately." and "Voice quality will be reviewed in a separate
live-audio step."

---

## 15. Governance unchanged

No `domain-pack` edit. No `SIGNED_OFF` written into the repo. No
`live_tutor_review_status` change. No API write. The console gathers a human
opinion into a downloaded file; a separate later task will read those results
and apply them after our own review.

---

## 16. Output file path outside the repo

```
C:\najm\Saudi-English-human-review\HR-UI-01\M01-A1-HUMAN-REVIEW-CONSOLE.html
```

Byte-identical to the committed `tools/human-review/m01-a1/` copy. It depends on
no file beside it and can be sent to the reviewer on its own.

---

## 17. Not done (out of scope, by design)

The human review itself · signoff integration (reading the exported results back
into the repo) · Fish live · STT · live LLM · end-to-end/live-audio testing ·
M02–M08, A2/B1 · the other pending native-review items.
