import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { createLessonPlanPostHandler } from "../app/api/knowledge/lesson-plan/route.ts";
import { createCoachGroundingContext, runDeterministicMockCoach } from "../lib/coach/grounding.ts";
import { CEFR_LEVELS, MODULE_IDS } from "../lib/knowledge/contracts.ts";
import { auditLessonCoverage, createPedagogicalLessonPlan } from "../lib/knowledge/pedagogy.ts";
import { getItemById, getKnowledgeRuntimeSummary } from "../lib/knowledge/runtime.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const levelRank = { A1: 0, A2: 1, B1: 2 };
const reviewIds = new Set(getKnowledgeRuntimeSummary().review_excluded_item_ids);

function selected(plan) {
  return [...plan.lesson_words, ...plan.phrases, plan.primary_dialogue, ...plan.common_errors, ...plan.pronunciation, ...plan.expressions];
}

test("coverage audit reports all 24 contexts and explicitly exposes sparse M08/B1", () => {
  const rows = auditLessonCoverage();
  assert.equal(rows.length, 24);
  const keys = new Set(rows.map((row) => `${row.module.id}/${row.target_cefr_level}`));
  assert.equal(keys.size, 24);
  const m08b1 = rows.find((row) => row.module.id === "M08" && row.target_cefr_level === "B1");
  assert.ok(m08b1);
  // EXP-08A: M08/B1 lost its only exact-level common error to human review (error-m08-006), so
  // the exact count drops by one and the audit now names common_errors as a scarcity reason.
  // Surfacing that debt is the point of this audit, so it is asserted rather than hidden.
  assert.equal(m08b1.exact_counts.total, 3);
  assert.equal(m08b1.exact_counts.common_errors, 0);
  assert.equal(m08b1.lower_support_item_count, 39);
  assert.equal(m08b1.is_sparse, true);
  assert.ok(m08b1.scarcity_reasons.some((reason) => reason.startsWith("phrases:")));
  assert.ok(m08b1.scarcity_reasons.some((reason) => reason.startsWith("common_errors:")));

  // EXP-08A.1 (QA-02 §15): the composer backfills M08/B1 from A1/A2 supporting review and stays
  // shortfall-free, which is right for internal testing but must never read as "M08 is a complete
  // B1 module". The audit now says so in the data, for every context and for this one especially.
  for (const row of rows) {
    assert.equal(row.live_tutor_eligible, false, `${row.module.id}/${row.target_cefr_level} cannot be live yet`);
    assert.ok(row.live_tutor_block_reasons.some((reason) => /native en-US signoff is outstanding/.test(reason)));
  }
  assert.ok(
    m08b1.live_tutor_block_reasons.some((reason) => /insufficient exact-level coverage: phrases is 0/.test(reason)),
    "M08/B1 must declare that it has no exact-level phrases of its own",
  );
  assert.ok(
    m08b1.live_tutor_block_reasons.some((reason) => /insufficient exact-level coverage: common_errors is 0/.test(reason)),
    "M08/B1 must declare that it has no exact-level common errors of its own",
  );
  // A context with real exact-level content carries only the signoff reason, so the scarcity
  // signal stays specific instead of being reported everywhere.
  const m01a1 = rows.find((row) => row.module.id === "M01" && row.target_cefr_level === "A1");
  assert.equal(m01a1.live_tutor_block_reasons.length, 1);
});

test("all 24 plans obey cumulative CEFR policy, exact dialogue level, ids, sources, and review gate", () => {
  for (const moduleId of MODULE_IDS) for (const targetLevel of CEFR_LEVELS) {
    const plan = createPedagogicalLessonPlan({ module_id: moduleId, target_cefr_level: targetLevel, session_seed: "policy-check" });
    assert.equal(plan.primary_dialogue.item.cefr_level, targetLevel);
    assert.equal(plan.primary_dialogue.role, "primary_target");
    // EXP-08A: the retained review set is a floor, not a fixed number. Every review-required
    // item must still be excluded from every plan, which line 45 below checks item by item.
    assert.ok(plan.total_review_excluded_count >= 19);
    assert.equal(plan.total_review_excluded_count, reviewIds.size);
    assert.ok(plan.primary_target_item_ids.length > 0);
    assert.equal(new Set([...plan.primary_target_item_ids, ...plan.supporting_review_item_ids]).size, selected(plan).length);

    for (const value of selected(plan)) {
      assert.ok(getItemById(value.item.id), `${value.item.id} must be canonical`);
      assert.ok(!reviewIds.has(value.item.id), `${value.item.id} must not require review`);
      assert.ok(levelRank[value.item.cefr_level] <= levelRank[targetLevel], `${value.item.id} must not exceed ${targetLevel}`);
      assert.ok(value.item.source_ids.every((sourceId) => plan.source_ids.includes(sourceId)));
      if (value.item.cefr_level === targetLevel) assert.equal(value.role, "primary_target");
      else {
        assert.equal(value.role, "supporting_review");
        assert.ok(plan.supporting_review_item_ids.includes(value.item.id));
        assert.ok(!plan.primary_target_item_ids.includes(value.item.id));
      }
    }
    assert.ok(plan.excluded_review_item_ids.every((id) => reviewIds.has(id)));
    assert.ok(plan.sources.every((source) => plan.source_ids.includes(source.id)));
  }
});

test("the same input and session seed produce a byte-identical plan", () => {
  const input = { module_id: "M06", target_cefr_level: "B1", session_seed: "repeatable-42", session_goal: "shopping" };
  assert.equal(JSON.stringify(createPedagogicalLessonPlan(input)), JSON.stringify(createPedagogicalLessonPlan(input)));
});

test("M08/B1 stays useful while A1/A2 content is review only and expressions remain empty", () => {
  const plan = createPedagogicalLessonPlan({ module_id: "M08", target_cefr_level: "B1", session_seed: "m08-proof" });
  // EXP-08A: error-m08-006 ("look forward to meeting") was M08's only B1 common error and is now
  // review_required, because the structure it corrects is represented in M08 only by
  // idiom-m08-001, which is itself under review. Grounding an approved error in a withheld item
  // is not allowed, so the error moves to human review rather than being wired to something
  // unrelated. The composer backfills from supporting review, so the primary/supporting split
  // shifts by one while the combined lesson stays the same size and shortfall-free.
  assert.equal(plan.selection_counts.primary.total, 3);
  assert.equal(plan.selection_counts.supporting_review.total, 14);
  assert.equal(plan.selection_counts.combined.vocabulary, 8);
  assert.equal(plan.selection_counts.combined.phrases, 4);
  assert.equal(plan.selection_counts.combined.dialogues, 1);
  assert.equal(plan.selection_counts.combined.common_errors, 2);
  assert.equal(plan.selection_counts.combined.pronunciation, 2);
  assert.equal(plan.selection_counts.combined.expressions, 0);
  assert.ok(plan.supporting_review_item_ids.length > 0);
  assert.ok(selected(plan).filter((value) => value.item.cefr_level !== "B1").every((value) => value.role === "supporting_review"));
  assert.equal(plan.constraints.shortfalls.length, 0, "zero expressions is valid because the target is zero to one");
});

test("grounding contains selected knowledge only and the deterministic mock uses no provider", () => {
  const plan = createPedagogicalLessonPlan({ module_id: "M01", target_cefr_level: "A1", session_seed: "grounded" });
  const grounding = createCoachGroundingContext(plan);
  const exchange = runDeterministicMockCoach(grounding);
  assert.equal(grounding.supporting_review.length, 0);
  assert.equal(grounding.primary_dialogue.cefr_level, "A1");
  assert.ok(grounding.primary_targets.length < 365);
  assert.deepEqual(grounding.source_ids, plan.source_ids);
  assert.equal(exchange.provider, "deterministic-local-mock");
  assert.ok(exchange.grounded_item_ids.every((id) => id === grounding.primary_dialogue.id || grounding.primary_targets.some((item) => item.id === id)));
  assert.ok(grounding.guardrails.some((rule) => rule.includes("Do not invent")));
});

test("lesson-plan API returns 200 locally and rejects malformed, unknown, and incompatible input with 400", async () => {
  const handler = createLessonPlanPostHandler();
  const valid = await handler(jsonRequest({ module_id: "M01", target_cefr_level: "A1", session_seed: "api-test" }));
  assert.equal(valid.status, 200);
  assert.equal((await valid.json()).mock_coach_exchange.provider, "deterministic-local-mock");
  for (const body of [
    { module_id: "M09", target_cefr_level: "A1" },
    { module_id: "M01", target_cefr_level: "C2" },
    { module_id: "M01", target_cefr_level: "A1", extra: true },
    { module_id: "M01", target_cefr_level: "A1", session_goal: "shopping" },
  ]) {
    const response = await handler(jsonRequest(body));
    assert.equal(response.status, 400);
  }
});

test("EXP-06C page and runtime have no live provider, Fish, Agent, audio, or external fetch path", async () => {
  const files = [
    "lib/knowledge/pedagogy.ts", "lib/coach/grounding.ts", "app/api/knowledge/lesson-plan/route.ts",
    "app/exp-06c/page.tsx", "app/exp-06c/lesson-composer-lab.tsx",
  ];
  const source = (await Promise.all(files.map((file) => readFile(path.join(root, file), "utf8")))).join("\n");
  assert.doesNotMatch(source, /generateCoachResult|generateCoachResultWithGemini|generateCoachResultWithOpenAI|@fishaudio\/agent-client|api\.fish|knowledge-sources/i);
  assert.doesNotMatch(source, /fetch\s*\(\s*["']https?:|speechSynthesis|AudioContext|type=["']file/i);
  assert.match(source, /fetch\("\/api\/knowledge\/lesson-plan"/);
  assert.match(source, /deterministic-local-mock/);
});

function jsonRequest(body) {
  return new Request("http://localhost/api/knowledge/lesson-plan", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}
