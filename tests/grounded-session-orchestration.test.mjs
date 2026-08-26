import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { createGroundedSessionPostHandler } from "../app/api/session/grounded/route.ts";
import { CEFR_LEVELS, MODULE_IDS } from "../lib/knowledge/contracts.ts";
import { createPedagogicalLessonPlan } from "../lib/knowledge/pedagogy.ts";
import { getKnowledgeRuntimeSummary } from "../lib/knowledge/runtime.ts";
import {
  MAX_GROUNDED_SESSION_TURNS,
  MAX_SESSION_SUMMARY_CORRECTIONS,
  MAX_SESSION_SUMMARY_VOCABULARY,
  parseGroundedSessionAction,
} from "../lib/session/grounded-contracts.ts";
import { executeGroundedSessionAction } from "../lib/session/grounded-runtime.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const excludedReviewIds = new Set(getKnowledgeRuntimeSummary().review_excluded_item_ids);

function start(module_id = "M01", cefr_level = "A1", session_seed = "session-test") {
  return executeGroundedSessionAction(parseGroundedSessionAction({
    action: "start", module_id, cefr_level, session_seed,
  }));
}

function submit(session, learner_transcript) {
  return executeGroundedSessionAction(parseGroundedSessionAction({
    action: "submit_turn",
    session,
    learner_transcript,
    expected_turn_number: session.turn_number + 1,
  }));
}

function complete(session) {
  return executeGroundedSessionAction(parseGroundedSessionAction({
    action: "complete", session, reason: "learner_finished",
  }));
}

function review(session) {
  return executeGroundedSessionAction(parseGroundedSessionAction({ action: "get_review", session }));
}

test("start builds a deterministic ready session for all 24 module and CEFR combinations", () => {
  for (const moduleId of MODULE_IDS) for (const level of CEFR_LEVELS) {
    const session = start(moduleId, level, "all-contexts");
    assert.equal(session.module_id, moduleId);
    assert.equal(session.cefr_level, level);
    assert.equal(session.status, "ready");
    assert.equal(session.turn_number, 0);
    assert.equal(session.logical_started_at, 0);
    assert.equal(session.logical_completed_at, null);
    assert.match(session.plan_id, new RegExp(`^lesson-${moduleId}-${level}-`));
    assert.equal(session.grounding_id, `grounding-${session.plan_id}`);
    assert.equal(JSON.stringify(session), JSON.stringify(start(moduleId, level, "all-contexts")));
  }
});

test("valid state transitions are ready to active to completed to review", () => {
  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  const completed = complete(active);
  const reviewed = review(completed);
  assert.deepEqual([ready.status, active.status, completed.status, reviewed.status], ["ready", "active", "completed", "review"]);
  assert.equal(active.turn_number, 1);
  assert.equal(completed.logical_completed_at, 1);
  assert.equal(completed.completion_reason, "learner_finished");
  assert.ok(completed.final_summary);
  assert.deepEqual(reviewed.final_summary, completed.final_summary);
});

test("invalid transitions, skipped turns, duplicate turns, and post-completion turns are rejected", () => {
  const ready = start();
  assert.throws(() => complete(ready), /active session/);
  assert.throws(() => review(ready), /only after session completion/);
  assert.throws(() => executeGroundedSessionAction(parseGroundedSessionAction({
    action: "submit_turn", session: ready, learner_transcript: "hello", expected_turn_number: 2,
  })), /skipped or repeated/);
  const active = submit(ready, "hello");
  assert.throws(() => executeGroundedSessionAction(parseGroundedSessionAction({
    action: "submit_turn", session: active, learner_transcript: "again", expected_turn_number: 1,
  })), /skipped or repeated/);
  const completed = complete(active);
  assert.throws(() => submit(completed, "too late"), /after session completion/);
  assert.throws(() => complete(completed), /Only an active session/);
  assert.throws(() => review(review(completed)), /only after session completion/);
});

test("the sixth turn completes automatically and the MVP never accepts a seventh turn", () => {
  let session = start("M02", "A2", "six-turns");
  for (let index = 1; index <= MAX_GROUNDED_SESSION_TURNS; index += 1) {
    session = submit(session, `Practice response number ${index}.`);
    assert.equal(session.turn_number, index);
    assert.equal(session.status, index === MAX_GROUNDED_SESSION_TURNS ? "completed" : "active");
  }
  assert.equal(session.completion_reason, "max_turns_reached");
  assert.equal(session.turns.at(-1).coach_response.follow_up_question, null);
  assert.throws(() => submit(session, "seventh"), /Invalid expected_turn_number|after session completion/);
});

test("the server rejects client IDs, sources, knowledge, and tampered snapshots", async () => {
  const handler = createGroundedSessionPostHandler();
  const injected = await handler(jsonRequest({
    action: "start", module_id: "M01", cefr_level: "A1", session_seed: "reject", source_ids: ["fake"],
  }));
  assert.equal(injected.status, 400);
  const ready = start("M01", "A1", "tamper");
  const active = submit(ready, "Hello.");
  for (const tampered of [
    { ...active, plan_id: "fake-plan" },
    { ...active, grounding_id: "fake-grounding" },
    { ...active, used_target_item_ids: ["fake-item"] },
    { ...active, source_ids: ["fake-source"] },
    { ...active, turns: active.turns.map((turn) => ({ ...turn, coach_response: { ...turn.coach_response, used_target_item_ids: ["fake"] } })) },
  ]) {
    const response = await handler(jsonRequest({
      action: "submit_turn", session: tampered, learner_transcript: "Next.", expected_turn_number: 2,
    }));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "invalid_session_snapshot");
  }
});

test("stateless replay returns byte-identical results for the same seed and transcripts", async () => {
  const handler = createGroundedSessionPostHandler();
  const initialBody = { action: "start", module_id: "M04", cefr_level: "B1", session_seed: "repeatable" };
  const firstStart = await (await handler(jsonRequest(initialBody))).json();
  const secondStart = await (await handler(jsonRequest(initialBody))).json();
  assert.equal(JSON.stringify(firstStart), JSON.stringify(secondStart));
  const turnBody = { action: "submit_turn", session: firstStart, learner_transcript: "I am ready.", expected_turn_number: 1 };
  const firstTurn = await (await handler(jsonRequest(turnBody))).json();
  const secondTurn = await (await handler(jsonRequest(turnBody))).json();
  assert.equal(JSON.stringify(firstTurn), JSON.stringify(secondTurn));
});

test("summary limits are adapted from WS-05 and use actual corrections and primary vocabulary only", () => {
  const seed = "summary-limits";
  const plan = createPedagogicalLessonPlan({ module_id: "M01", target_cefr_level: "A1", session_seed: seed });
  let session = start("M01", "A1", seed);
  const errors = plan.common_errors.map(({ item }) => item.wrong);
  for (let index = 0; index < MAX_GROUNDED_SESSION_TURNS; index += 1) {
    session = submit(session, errors[index % errors.length] ?? `Valid practice ${index}.`);
  }
  const summary = session.final_summary;
  assert.ok(summary);
  assert.ok(summary.corrections.length <= MAX_SESSION_SUMMARY_CORRECTIONS);
  assert.ok(summary.vocabulary.length <= MAX_SESSION_SUMMARY_VOCABULARY);
  assert.ok(summary.corrections.every((correction) => session.turns.some((turn) =>
    turn.learner_transcript.includes(correction.original_text) &&
    turn.coach_response.correction?.evidence_item_id === correction.evidence_item_id)));
  assert.ok(summary.vocabulary.every(({ item_id }) =>
    plan.lesson_words.some(({ role, item }) => role === "primary_target" && item.id === item_id) &&
    session.used_target_item_ids.includes(item_id)));
});

test("summary never exposes excluded review items or counts lower review as a new B1 target", () => {
  let session = start("M08", "B1", "m08-review-proof");
  session = submit(session, "Our team has an idea.");
  session = submit(session, "We look forward to meet the team.");
  session = complete(session);
  const summary = session.final_summary;
  const plan = createPedagogicalLessonPlan({ module_id: "M08", target_cefr_level: "B1", session_seed: "m08-review-proof" });
  assert.ok(summary);
  assert.ok(summary.supporting_review_item_ids.length > 0);
  assert.ok(summary.supporting_review_item_ids.every((id) => plan.supporting_review_item_ids.includes(id)));
  assert.ok(summary.practiced_primary_target_item_ids.every((id) => plan.primary_target_item_ids.includes(id)));
  assert.equal(summary.practiced_primary_target_item_ids.some((id) => summary.supporting_review_item_ids.includes(id)), false);
  assert.ok([...summary.practiced_item_ids, ...summary.next_focus.item_ids].every((id) => !excludedReviewIds.has(id)));
});

test("the score is explicitly textual and never claims pronunciation measurement", () => {
  const summary = complete(submit(start(), "Hello. I am ready.")).final_summary;
  assert.ok(summary);
  assert.ok(summary.overall_score >= 0 && summary.overall_score <= 100);
  assert.equal(summary.score_basis, "textual-learning-evidence-only");
  assert.equal(summary.pronunciation_score, null);
  assert.match(summary.score_note_ar, /ليست Pronunciation Score/);
});

test("M01/A1 and sparse M08/B1 both complete with grounded summaries", () => {
  for (const [moduleId, level, seed] of [["M01", "A1", "accept-m01"], ["M08", "B1", "accept-m08"]]) {
    let session = start(moduleId, level, seed);
    session = submit(session, "Hello. I want to practice this lesson.");
    session = submit(session, "This is my second text response.");
    session = complete(session);
    assert.equal(session.status, "completed");
    assert.equal(session.final_summary.turn_count, 2);
    assert.equal(session.final_summary.completion_reason, "learner_finished");
    assert.ok(session.final_summary.practiced_primary_target_item_ids.length > 0);
    assert.ok(session.final_summary.source_ids.length > 0);
  }
});

test("invalid API input returns 400 and oversized input returns 413", async () => {
  const handler = createGroundedSessionPostHandler();
  for (const value of [
    {},
    { action: "unknown" },
    { action: "start", module_id: "M09", cefr_level: "A1", session_seed: "x" },
    { action: "start", module_id: "M01", cefr_level: "C2", session_seed: "x" },
  ]) assert.equal((await handler(jsonRequest(value))).status, 400);
  const malformed = new Request("http://localhost/api/session/grounded", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{not-json",
  });
  assert.equal((await handler(malformed)).status, 400);

  const oversized = new Request("http://localhost/api/session/grounded", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Content-Length": "70000" },
    body: JSON.stringify({ action: "start" }),
  });
  assert.equal((await handler(oversized)).status, 413);
});

test("EXP-06E uses the internal grounded runtime with no LLM, Fish, voice, external fetch, or server memory", async () => {
  const files = [
    "lib/session/grounded-contracts.ts",
    "lib/session/grounded-runtime.ts",
    "app/api/session/grounded/route.ts",
  ];
  const source = (await Promise.all(files.map((file) => readFile(path.join(root, file), "utf8")))).join("\n");
  const pageSource = await readFile(path.join(root, "app/exp-06e/grounded-session-lab.tsx"), "utf8");
  assert.match(pageSource, /fetch\("\/api\/session\/grounded"/);
  assert.doesNotMatch(pageSource, /fetch\s*\(\s*["']https?:|speechSynthesis|AudioContext|\/api\/tts|type=["']file/i);
  assert.match(pageSource, /Grounded session: Local deterministic mode — No LLM or voice call executed/);
  assert.doesNotMatch(source, /Gemini|OpenAI|api\.fish|@fishaudio|speechSynthesis|AudioContext|\/api\/tts/i);
  assert.doesNotMatch(source, /fetch\s*\(|new Map\s*\(\s*\)\s*;|globalThis|process\.env/i);
  assert.match(source, /executeKnowledgeGroundedCoach/);
  assert.match(source, /createPedagogicalLessonPlan/);
  assert.match(source, /createCoachGroundingContext/);
});

test("WS-05 reusable invariants remain covered without importing its obsolete Gemini path", async () => {
  assert.equal(MAX_SESSION_SUMMARY_CORRECTIONS, 3);
  assert.equal(MAX_SESSION_SUMMARY_VOCABULARY, 5);
  const reconciliation = await readFile(path.join(root, "docs/reconciliation/EXP-06E-WS-05.md"), "utf8");
  assert.match(reconciliation, /ee5b8a0fcb7ef66d4cc8d4c2eed3c02a71c19130/);
  assert.match(reconciliation, /Gemini.*غير مناسب/);
  assert.match(reconciliation, /التصحيح.*كلام المتعلم/);
});

function jsonRequest(body) {
  return new Request("http://localhost/api/session/grounded", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
