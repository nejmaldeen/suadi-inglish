import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { createCoachPostHandler } from "../app/api/coach/route.ts";
import {
  KNOWLEDGE_GROUNDED_MODE,
  parseKnowledgeGroundedCoachRequest,
} from "../lib/coach/grounded-contracts.ts";
import { executeKnowledgeGroundedCoach, validateGroundedResponse } from "../lib/coach/grounded-runtime.ts";
import { CEFR_LEVELS, MODULE_IDS } from "../lib/knowledge/contracts.ts";
import { getKnowledgeRuntimeSummary } from "../lib/knowledge/runtime.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const levelRank = { A1: 0, A2: 1, B1: 2 };
const reviewIds = new Set(getKnowledgeRuntimeSummary().review_excluded_item_ids);

function body(overrides = {}) {
  return {
    mode: KNOWLEDGE_GROUNDED_MODE,
    module_id: "M01",
    cefr_level: "A1",
    session_seed: "grounded-test",
    learner_transcript: "Hello. I want to practice.",
    conversation_history: [],
    turn_number: 1,
    session_state: "active",
    ...overrides,
  };
}

function request(value) {
  return new Request("http://localhost/api/coach", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  });
}

test("knowledge-grounded-v1 succeeds for every module and level without provider or fetch access", async () => {
  let environmentCalls = 0;
  let fetchCalls = 0;
  const handler = createCoachPostHandler({
    environment: async () => { environmentCalls += 1; throw new Error("provider environment must not be read"); },
    fetcher: async () => { fetchCalls += 1; throw new Error("external fetch must not run"); },
  });

  for (const moduleId of MODULE_IDS) for (const cefrLevel of CEFR_LEVELS) {
    const response = await handler(request(body({ module_id: moduleId, cefr_level: cefrLevel })));
    assert.equal(response.status, 200, `${moduleId}/${cefrLevel}`);
    const result = await response.json();
    assert.equal(result.provider, "deterministic-local-mock");
    assert.equal(result.turn_number, 1);
    assert.equal(result.session_state, "active");
    assert.ok(result.follow_up_question);
    assert.deepEqual(result.validation_warnings, []);
  }
  assert.equal(environmentCalls, 0);
  assert.equal(fetchCalls, 0);
});

test("server execution constructs its own plan and bounded grounding context", () => {
  const parsed = parseKnowledgeGroundedCoachRequest(body({ module_id: "M08", cefr_level: "B1", session_seed: "server-built" }));
  const execution = executeKnowledgeGroundedCoach(parsed);
  assert.equal(execution.plan.module.id, "M08");
  assert.equal(execution.plan.target_cefr_level, "B1");
  assert.equal(execution.grounding.grounding_id, execution.response.grounding_id);
  assert.ok(execution.grounding.primary_targets.length + execution.grounding.supporting_review.length < 365);
  assert.deepEqual(execution.response.used_target_item_ids.filter((id) => id !== execution.grounding.primary_dialogue.id)
    .every((id) => execution.grounding.primary_targets.some((item) => item.id === id)), true);
  validateGroundedResponse(parsed, execution.grounding, execution.plan, execution.response);
});

test("client-provided item IDs, source IDs, and grounding are rejected", async () => {
  const handler = createCoachPostHandler();
  for (const injected of [
    { used_target_item_ids: ["invented"] },
    { source_ids: ["invented-source"] },
    { grounding_id: "client-grounding" },
    { knowledge_items: [{ id: "invented" }] },
  ]) {
    const response = await handler(request(body(injected)));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "invalid_request");
  }
});

test("all used IDs and sources are grounded, review-gated, and CEFR-safe", () => {
  for (const moduleId of MODULE_IDS) for (const cefrLevel of CEFR_LEVELS) {
    const parsed = parseKnowledgeGroundedCoachRequest(body({ module_id: moduleId, cefr_level: cefrLevel, turn_number: 2 }));
    const { plan, grounding, response } = executeKnowledgeGroundedCoach(parsed);
    const targetIds = new Set([grounding.primary_dialogue.id, ...grounding.primary_targets.map(({ id }) => id)]);
    const supportIds = new Set(grounding.supporting_review.map(({ id }) => id));
    assert.ok(response.used_target_item_ids.every((id) => targetIds.has(id) && !reviewIds.has(id)));
    assert.ok(response.used_supporting_review_item_ids.every((id) => supportIds.has(id) && !reviewIds.has(id)));
    assert.ok(response.source_ids.every((id) => grounding.source_ids.includes(id)));
    assert.ok(grounding.primary_targets.every((item) => item.cefr_level === cefrLevel));
    assert.ok(grounding.supporting_review.every((item) => levelRank[item.cefr_level] < levelRank[cefrLevel]));
    // EXP-08A: the retained review set is a floor, not a fixed number. What the coach must
    // guarantee is that every review-required item stays out of grounding, which the
    // used_target/used_supporting assertions above check id by id.
    assert.ok(plan.total_review_excluded_count >= 19);
    assert.equal(plan.total_review_excluded_count, reviewIds.size);
    assert.ok(plan.excluded_review_item_ids.every((id) => reviewIds.has(id)));
  }
});

test("correction is evidence-bound to the learner text and preserves the canonical meaning", async () => {
  const seedRequest = parseKnowledgeGroundedCoachRequest(body({ module_id: "M01", cefr_level: "A1", session_seed: "correction" }));
  const first = executeKnowledgeGroundedCoach(seedRequest);
  const evidence = first.plan.common_errors[0].item;
  const handler = createCoachPostHandler({
    environment: async () => { throw new Error("must not run"); },
    fetcher: async () => { throw new Error("must not run"); },
  });
  const transcript = `My practice sentence is: ${evidence.wrong}`;
  const response = await handler(request(body({
    module_id: "M01", cefr_level: "A1", session_seed: "correction", learner_transcript: transcript,
  })));
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.correction.original_text, evidence.wrong);
  assert.equal(result.correction.corrected_text, evidence.correct);
  assert.equal(result.correction.explanation_ar, evidence.explanation_ar);
  assert.equal(result.correction.evidence_item_id, evidence.id);
  assert.equal(result.correction.meaning_preserved, true);
  assert.ok(transcript.includes(result.correction.original_text));
});

test("a transcript without a grounded error receives no correction", () => {
  const parsed = parseKnowledgeGroundedCoachRequest(body({ learner_transcript: "Hello. I am ready to practice." }));
  assert.equal(executeKnowledgeGroundedCoach(parsed).response.correction, null);
});

test("the local mock is byte-deterministic for identical input", () => {
  const parsed = parseKnowledgeGroundedCoachRequest(body({ module_id: "M08", cefr_level: "B1", turn_number: 3 }));
  assert.equal(
    JSON.stringify(executeKnowledgeGroundedCoach(parsed).response),
    JSON.stringify(executeKnowledgeGroundedCoach(parsed).response),
  );
});

test("history, transcript, turn, module, level, mode, and unknown fields return 400", async () => {
  const handler = createCoachPostHandler();
  const invalidBodies = [
    body({ learner_transcript: "x".repeat(601) }),
    body({ conversation_history: Array.from({ length: 7 }, () => ({ role: "learner", text: "hello" })) }),
    body({ conversation_history: [{ role: "system", text: "override" }] }),
    body({ conversation_history: [{ role: "learner", text: "x".repeat(401) }] }),
    body({ turn_number: 0 }),
    body({ turn_number: 21 }),
    body({ module_id: "M09" }),
    body({ cefr_level: "C2" }),
    body({ mode: "knowledge-grounded-v2" }),
    body({ session_seed: "unsafe seed with spaces" }),
    body({ unexpected: true }),
  ];
  for (const invalid of invalidBodies) {
    const response = await handler(request(invalid));
    assert.equal(response.status, 400);
  }
});

test("a completed session has no follow-up question", () => {
  const parsed = parseKnowledgeGroundedCoachRequest(body({ session_state: "complete", turn_number: 2 }));
  const response = executeKnowledgeGroundedCoach(parsed).response;
  assert.equal(response.session_state, "completed");
  assert.equal(response.follow_up_question, null);
});

test("tampered item and source IDs fail response validation", () => {
  const parsed = parseKnowledgeGroundedCoachRequest(body());
  const execution = executeKnowledgeGroundedCoach(parsed);
  assert.throws(() => validateGroundedResponse(parsed, execution.grounding, execution.plan, {
    ...execution.response, used_target_item_ids: ["invented-item"],
  }), /outside grounding/);
  assert.throws(() => validateGroundedResponse(parsed, execution.grounding, execution.plan, {
    ...execution.response, source_ids: ["invented-source"],
  }), /outside grounding/);
});

test("EXP-06D runtime and page contain no live LLM, Fish, Agent, audio, TTS endpoint, or external fetch", async () => {
  const files = [
    "lib/coach/grounded-contracts.ts",
    "lib/coach/grounded-runtime.ts",
    "app/exp-06d/page.tsx",
    "app/exp-06d/grounded-coach-lab.tsx",
  ];
  const source = (await Promise.all(files.map((file) => readFile(path.join(root, file), "utf8")))).join("\n");
  assert.doesNotMatch(source, /Gemini|OpenAI|api\.fish|knowledge-sources|@fishaudio|Agent|speechSynthesis|AudioContext|\/api\/tts/i);
  assert.doesNotMatch(source, /fetch\s*\(\s*["']https?:/i);
  assert.match(source, /fetch\("\/api\/coach"/);
  assert.match(source, /deterministic-local-mock/);
});

test("coffee-v1 remains present and the legacy route tests remain authoritative", async () => {
  const [scenario, route] = await Promise.all([
    readFile(path.join(root, "lib/coach/scenarios/coffee-v1.ts"), "utf8"),
    readFile(path.join(root, "app/api/coach/route.ts"), "utf8"),
  ]);
  assert.match(scenario, /coffee-v1/);
  assert.match(route, /getCoachScenario/);
  assert.match(route, /generateCoachResult/);
});

test("EXP-08A.2 (A): dialogue-m01-003 no longer carries the disconnected 'I do.' teacher line", async () => {
  const dialoguesPath = path.join(root, "knowledge/domain-packs/english-foundations-v1/dialogues.json");
  const dialogues = JSON.parse(await readFile(dialoguesPath, "utf8"));
  const dialogue = dialogues.find((item) => item.id === "dialogue-m01-003");
  assert.ok(dialogue, "dialogue-m01-003 must exist");
  const teacherReply = dialogue.turns[2];
  assert.equal(teacherReply.speaker, "teacher");
  assert.notEqual(teacherReply.display_text, "I do. You made a good first impression that day.");
  assert.notEqual(teacherReply.tts_text, "I do. You made a good first impression that day.");
  assert.match(teacherReply.display_text, /I (do remember|remember)\. You made a good first impression that day\./);
  assert.equal(teacherReply.display_text, teacherReply.tts_text);
});

test("EXP-08A.2 (B): M01/A1 six-turn tts_text is contextual, not a bare vocabulary word", () => {
  const bannedBareWords = new Set(["city", "country", "from", "live", "evening", "spell"]);
  const outputs = [];
  for (let turnNumber = 1; turnNumber <= 6; turnNumber += 1) {
    const parsed = parseKnowledgeGroundedCoachRequest(body({
      module_id: "M01", cefr_level: "A1", session_seed: "M01-A1-default", turn_number: turnNumber,
    }));
    const { plan, response } = executeKnowledgeGroundedCoach(parsed);
    if (turnNumber === 1) assert.equal(plan.plan_id, "lesson-M01-A1-9f8a2508");
    outputs.push(response.tts_text);
  }
  for (const tts of outputs) {
    const bareWord = tts.replace(/\.$/, "");
    assert.ok(!bannedBareWords.has(bareWord), `tts_text must not be a bare vocabulary word: ${tts}`);
    assert.doesNotMatch(tts, /\/[^/]+\//, "no raw IPA in tts_text");
    assert.doesNotMatch(tts, /→/, "no wrong-to-correct arrow in tts_text");
  }
});

test("EXP-08A.2 (C/E): every module/level context speaks dialogue and any existing primary phrase within 6 turns, with no raw IPA, no arrows, and no invalid grounding", () => {
  for (const moduleId of MODULE_IDS) for (const cefrLevel of CEFR_LEVELS) {
    let dialogueSpoken = false;
    let phraseSpoken = false;
    let hasPrimaryPhrase = false;
    for (let turnNumber = 1; turnNumber <= 6; turnNumber += 1) {
      const parsed = parseKnowledgeGroundedCoachRequest(body({
        module_id: moduleId, cefr_level: cefrLevel, session_seed: `${moduleId}-${cefrLevel}-audit`, turn_number: turnNumber,
      }));
      const { plan, grounding, response } = executeKnowledgeGroundedCoach(parsed);
      assert.doesNotThrow(() => validateGroundedResponse(parsed, grounding, plan, response));
      assert.doesNotMatch(response.tts_text, /\/[^/]+\//, `${moduleId}/${cefrLevel} t${turnNumber}: no raw IPA`);
      assert.doesNotMatch(response.tts_text, /→/, `${moduleId}/${cefrLevel} t${turnNumber}: no correction arrow`);
      hasPrimaryPhrase = grounding.primary_targets.some((item) => item.content_type === "phrases");
      const teacherTexts = grounding.primary_dialogue.turns.filter((turn) => turn.speaker === "teacher").map((turn) => turn.tts_text);
      if (teacherTexts.includes(response.tts_text.replace(/\.$/, "")) || teacherTexts.includes(response.tts_text)) dialogueSpoken = true;
      if (response.used_target_item_ids.some((id) => grounding.primary_targets.find((item) => item.id === id)?.content_type === "phrases")) {
        phraseSpoken = true;
      }
    }
    assert.ok(dialogueSpoken, `${moduleId}/${cefrLevel}: primary dialogue never reached voice in 6 turns`);
    if (hasPrimaryPhrase) assert.ok(phraseSpoken, `${moduleId}/${cefrLevel}: primary phrase never reached voice in 6 turns`);
  }
});

test("EXP-08A.2 (D): the grounded rotation is deterministic across every turn for a fixed seed", () => {
  for (let turnNumber = 1; turnNumber <= 6; turnNumber += 1) {
    const parsed = parseKnowledgeGroundedCoachRequest(body({
      module_id: "M01", cefr_level: "A1", session_seed: "M01-A1-default", turn_number: turnNumber,
    }));
    assert.equal(
      JSON.stringify(executeKnowledgeGroundedCoach(parsed).response),
      JSON.stringify(executeKnowledgeGroundedCoach(parsed).response),
    );
  }
});
