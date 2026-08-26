import test from "node:test";
import assert from "node:assert/strict";
import { validatePack } from "../scripts/validate-english-foundations-pack.mjs";

test("EXP-06A.1 English foundations pack passes the evidence and quality gate", () => {
  const result = validatePack();
  assert.equal(result.item_count, 384);
  assert.equal(result.review_required_count, 19);
  assert.equal(result.metrics.phrase_recycling_percent, 100);
  assert.equal(result.metrics.dialogue_recycling_percent, 100);
});
