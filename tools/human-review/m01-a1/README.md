# HR-UI-01 — M01/A1 offline human-review console

An **internal tool**, not a product feature. It builds one self-contained HTML file that a
non-technical English reviewer opens by double-click (`file://`) to judge the M01/A1 learner
experience and export a structured decision file.

Nothing here is wired into the app, the lesson flow, the TTS runtime, or the knowledge policy.
It collects a human opinion and writes a JSON file. It signs nothing off.

## Files

| File | Role |
| --- | --- |
| `lib/collect-model.mjs` | Reads the legal content + deterministic runtime of this branch, verifies the frozen M01/A1 slice, returns the reviewer-facing model. Read-only. |
| `console-shell.html` | The UI: structure, CSS, and the vanilla classic-script app, with one `__HR_REVIEW_DATA__` placeholder. |
| `generate-console.mjs` | Inlines the model into the shell, runs the offline/no-network self-check, writes the output file(s). |
| `M01-A1-HUMAN-REVIEW-CONSOLE.html` | **Committed build output.** The file a reviewer receives. |
| `lib/browser-smoke.mjs` | Optional end-to-end check in headless Chrome/Edge (not part of `npm test`). |

## Build

```sh
node tools/human-review/m01-a1/generate-console.mjs            # writes the in-repo copy + the external share copy
node tools/human-review/m01-a1/generate-console.mjs --no-external
node tools/human-review/m01-a1/generate-console.mjs --check    # fails if the committed file is stale
```

External share copy path (outside the repo, not tracked):

```
C:\najm\Saudi-English-human-review\HR-UI-01\M01-A1-HUMAN-REVIEW-CONSOLE.html
```

The console runs with no server, no network, no CDN, no external fonts, no dependency. All state is
`localStorage` on the reviewer's machine under a key versioned by module, level, source SHA, and
console version. Export is a local browser download.

## Data provenance

- Source branch: `int/p03-grounded-dynamic-tts-bridge`
- Source SHA: `9325f1ff4a80bc3b134005967ee055c7db6b00ee` (pinned in `collect-model.mjs` as `EXPECTED_SOURCE_SHA`)
- Plan: `lesson-M01-A1-9f8a2508`, seed `M01-A1-default`
- Closure: 17 KnowledgeItems (verified against the live pedagogical plan — no drift from the brief)
- Generated surfaces: 14 (6 spoken outputs + 4 follow-up questions + 2 correction surfaces + 2 pronunciation surfaces)
- The six spoken outputs are asserted byte-for-byte against a fresh seeded six-turn session.

If `git rev-parse HEAD` no longer matches `EXPECTED_SOURCE_SHA`, the generator prints a warning:
regenerate and re-review deliberately, or update the constant on purpose.

## Tests

- `tests/human-review-console.test.mjs` — static + pure checks (runs in `npm test`, no new dependency).
- `node tools/human-review/m01-a1/lib/browser-smoke.mjs` — real DOM journey (needs a local Chrome/Edge).

## What this tool never does

Provider calls · Fish/ElevenLabs · STT · live LLM · browser speech synthesis · audio playback ·
writes to `app/`, `lib/`, `knowledge/`, `worker/` · changes to `live_tutor_review_status` or any
governance field · repo sign-off.
