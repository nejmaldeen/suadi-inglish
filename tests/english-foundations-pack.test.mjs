import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validatePack } from "../scripts/validate-english-foundations-pack.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packRoot = path.join(repoRoot, "knowledge", "domain-packs", "english-foundations-v1");
const read = (name) => JSON.parse(fs.readFileSync(path.join(packRoot, name), "utf8"));

const vocabulary = read("vocabulary.json");
const phrases = read("phrases.json");
const dialogues = read("dialogues.json");
const commonErrors = read("common-errors.json");
const pronunciation = read("pronunciation.json");
const expressions = read("idioms-proverbs.json");
const allItems = [...vocabulary, ...phrases, ...dialogues, ...commonErrors, ...pronunciation, ...expressions];
const itemById = new Map(allItems.map((item) => [item.id, item]));

// The 19 items EXP-06A.1 put under human review. None of them may be silently approved.
const ORIGINAL_REVIEW_IDS = [
  "phrase-m08-010", "phrase-m08-011", "phrase-m08-012",
  ...["m01", "m02", "m03", "m04", "m05", "m06", "m07", "m08"].flatMap((module) => [
    `idiom-${module}-001`,
    `idiom-${module}-002`,
  ]),
];

// These are regression guards over confirmed QA-01 defects. They prove a known bad string or
// broken link has not come back; they do not and cannot establish that the English reads
// naturally to a native speaker. That remains a human review question.

test("EXP-06A.1 pack identity and evidence gate still hold", () => {
  const result = validatePack();
  assert.equal(result.item_count, 384);
  assert.equal(vocabulary.length, 160);
  assert.equal(phrases.length, 96);
  assert.equal(dialogues.length, 24);
  assert.equal(commonErrors.length, 48);
  assert.equal(pronunciation.length, 40);
  assert.equal(expressions.length, 16);
});

test("EXP-08A review-required set may grow but never loses the original 19", () => {
  const result = validatePack();
  const underReview = new Set(allItems.filter((item) => item.needs_native_review).map((item) => item.id));
  for (const id of ORIGINAL_REVIEW_IDS) {
    assert.ok(underReview.has(id), `${id} lost its review flag`);
    assert.notEqual(itemById.get(id).runtime_status, "approved", `${id} must stay out of runtime`);
  }
  // The policy is a floor, not an exact count: escalating an item to human review is allowed.
  assert.ok(result.review_required_count >= ORIGINAL_REVIEW_IDS.length);
});

test("EXP-08A no approved item leaks a review-required target", () => {
  for (const item of allItems) {
    if (item.runtime_status !== "approved") continue;
    for (const targetId of item.target_item_ids ?? []) {
      const target = itemById.get(targetId);
      assert.ok(target, `${item.id} points at missing ${targetId}`);
      assert.equal(target.runtime_status, "approved", `${item.id} leaks ${targetId}`);
    }
  }
});

test("EXP-08A dialogue-m08-003 is grounded only in approved items", () => {
  const dialogue = itemById.get("dialogue-m08-003");
  assert.equal(dialogue.runtime_status, "approved");
  for (const targetId of dialogue.target_item_ids) {
    assert.equal(itemById.get(targetId).runtime_status, "approved");
  }
  for (const leaked of ["phrase-m08-010", "phrase-m08-011", "phrase-m08-012"]) {
    assert.ok(!dialogue.target_item_ids.includes(leaked), `${leaked} is still referenced`);
  }
});

test("EXP-08A approved common errors carry honest in-module grounding", () => {
  for (const item of commonErrors) {
    if (item.runtime_status !== "approved") {
      assert.ok(item.native_review_note, `${item.id} must document why it is held back`);
      continue;
    }
    assert.ok(item.target_item_ids.length > 0, `${item.id} has no grounding links`);
    for (const targetId of item.target_item_ids) {
      const target = itemById.get(targetId);
      assert.ok(target, `${item.id} points at missing ${targetId}`);
      assert.equal(target.module, item.module, `${item.id} grounds outside its module`);
      assert.equal(target.runtime_status, "approved");
    }
  }
});

test("EXP-08A the two misleading corrections are gone", () => {
  const bare = commonErrors.find(
    (item) => item.wrong.trim().toLowerCase() === "finished already" && item.correct.trim().toLowerCase() === "already finished",
  );
  assert.equal(bare, undefined, "the bare finished-already correction is back");

  const usually = commonErrors.find((item) => item.wrong.trim() === "I wake up usually.");
  assert.equal(usually, undefined, "end-position 'usually' is claimed ungrammatical again");

  const m08 = itemById.get("error-m08-005");
  assert.ok(/I've already finished/.test(m08.correct), "error-m08-005 should teach the verb form");
  const m03 = itemById.get("error-m03-001");
  assert.ok(m03.explanation_ar.includes("لا يوصف بأنه خطأ مطلق"), "error-m03-001 must not claim an absolute rule");
});

test("EXP-08A confirmed unnatural phrasing does not come back", () => {
  const packText = ["vocabulary.json", "phrases.json", "dialogues.json", "common-errors.json", "pronunciation.json", "idioms-proverbs.json"]
    .map((name) => fs.readFileSync(path.join(packRoot, name), "utf8"))
    .join("\n");
  for (const fragment of [
    "Goodbye for now. Could you spell your name?",
    "I sometimes make the journey to work by bus.",
    "Why did it change? Because the time changed.",
    "The service was helpful.",
    "Are you married or single?",
    "I need a return ticket.",
  ]) {
    assert.ok(!packText.includes(fragment), `banned text is back: ${fragment}`);
  }
});

test("EXP-08A dialogue-m01-001 answers the origin question", () => {
  const texts = itemById.get("dialogue-m01-001").turns.map((turn) => turn.display_text);
  const asked = texts.indexOf("Where are you from?");
  if (asked !== -1) {
    assert.notEqual(texts[asked + 1], "Good morning. I live in Riyadh.");
  }
  assert.ok(!texts.includes("Thanks. That helps."), "canned filler turn is back");
});

test("EXP-08A every dialogue is a coherent two-role exchange", () => {
  const isPureQuestion = (text) => {
    const sentences = text.split(/(?<=[.?!])\s+/).map((part) => part.trim()).filter(Boolean);
    return sentences.length > 0 && sentences.every((sentence) => sentence.endsWith("?"));
  };
  for (const moduleId of ["M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08"]) {
    const moduleDialogues = dialogues.filter((dialogue) => dialogue.module === moduleId);
    assert.equal(moduleDialogues.length, 3, `${moduleId} must have 3 dialogues`);
    assert.deepEqual(
      moduleDialogues.map((dialogue) => dialogue.cefr_level).sort(),
      ["A1", "A2", "B1"],
      `${moduleId} must cover A1, A2 and B1`,
    );
  }
  for (const dialogue of dialogues) {
    assert.ok(dialogue.situation, `${dialogue.id} must declare one situation`);
    assert.ok(dialogue.turns.length >= 5 && dialogue.turns.length <= 10, `${dialogue.id} has ${dialogue.turns.length} turns`);
    const speakers = dialogue.turns.map((turn) => turn.speaker);
    assert.equal(new Set(speakers).size, 2, `${dialogue.id} needs both roles`);
    for (let i = 2; i < speakers.length; i += 1) {
      assert.ok(
        !(speakers[i] === speakers[i - 1] && speakers[i - 1] === speakers[i - 2]),
        `${dialogue.id} has three turns in a row from one speaker`,
      );
    }
    for (let i = 1; i < dialogue.turns.length; i += 1) {
      const previous = dialogue.turns[i - 1];
      const current = dialogue.turns[i];
      assert.ok(
        !(previous.speaker !== current.speaker && isPureQuestion(previous.display_text) && isPureQuestion(current.display_text)),
        `${dialogue.id} answers a question with only another question at turn ${i + 1}`,
      );
    }
  }
});

test("EXP-08A recycling is measured by union, not forced per collection", () => {
  const result = validatePack();
  // Every word keeps at least one real application across phrases OR dialogues.
  assert.equal(result.metrics.instructional_recycling_percent, 100);
  assert.deepEqual(result.metrics.unused_instructionally, []);
  // Dialogue coverage is deliberately no longer pinned at 100%: forcing it is what stuffed the
  // dialogues. It is reported, not enforced.
  assert.ok(result.metrics.dialogue_recycling_percent < 100, "dialogues should no longer carry every word");

  // No dialogue target is padding: each must be an id the dialogue's own module owns.
  for (const dialogue of dialogues) {
    for (const targetId of dialogue.target_item_ids) {
      assert.equal(itemById.get(targetId).module, dialogue.module);
    }
  }
});

test("EXP-08A pronunciation drills are labelled honestly", () => {
  for (const item of pronunciation) {
    const drills = [...item.minimal_pairs, ...item.contrast_drills, ...item.stress_drills];
    assert.ok(drills.length > 0, `${item.id} has no drill`);
    if (/stress/i.test(item.sound_focus)) {
      assert.equal(item.minimal_pairs.length, 0, `${item.id} labels a stress contrast as a minimal pair`);
      assert.ok(item.stress_drills.length > 0, `${item.id} needs a stress drill`);
    }
  }
  // The four QA-01 HIGH pronunciation findings.
  assert.ok(/kf|st/.test(itemById.get("pronunciation-m03-001").sound_focus), "breakfast must target its real cluster");
  assert.ok(!/final cluster/i.test(itemById.get("pronunciation-m04-002").sound_focus), "answer has no final cluster");
  assert.deepEqual(itemById.get("pronunciation-m04-002").minimal_pairs, [], "answer/ant is not a minimal pair");
  assert.deepEqual(itemById.get("pronunciation-m05-004").minimal_pairs, [], "appointment/apartment is not a minimal pair");
  const colleague = itemById.get("pronunciation-m08-002");
  assert.deepEqual(colleague.minimal_pairs, [], "colleague/league is not a minimal pair");
  assert.equal(colleague.cefr_level, itemById.get("vocab-m01-017").cefr_level, "colleague drill must match its lexical level");
});

test("EXP-08A idiom-m08-002 describes a single sense and stays under review", () => {
  const idiom = itemById.get("idiom-m08-002");
  assert.equal(idiom.runtime_status, "review_required");
  assert.equal(idiom.expression_en, "work out");
  // The documented sense and the example must both be the transitive "devise a solution" sense.
  assert.ok(/مفعول به/.test(idiom.when_to_use), "the sense must be pinned to the transitive use");
  assert.ok(/work out a better plan/.test(idiom.example_en));
});

test("EXP-08A en-US is consistent in the remediated items", () => {
  assert.ok(/round-trip ticket/.test(itemById.get("vocab-m07-011").example_en));
  const packText = ["vocabulary.json", "phrases.json", "dialogues.json"]
    .map((name) => fs.readFileSync(path.join(packRoot, name), "utf8"))
    .join("\n");
  assert.ok(!/\b(favourite|colour|programme|city centre|at the weekend)\b/i.test(packText));
});

test("EXP-08A regeneration is deterministic and preserves the remediation", async () => {
  // The generator is the source of truth. If it could reproduce the old broken content over
  // these fixes, the JSON would silently drift back on the next harmonize run.
  const before = ["vocabulary.json", "phrases.json", "dialogues.json", "common-errors.json", "pronunciation.json", "idioms-proverbs.json", "manifest.json"]
    .map((name) => [name, fs.readFileSync(path.join(packRoot, name), "utf8")]);
  const { execFileSync } = await import("node:child_process");
  execFileSync(process.execPath, [path.join(repoRoot, "scripts", "harmonize-english-foundations-pack.mjs")], { stdio: "pipe" });
  for (const [name, content] of before) {
    assert.equal(fs.readFileSync(path.join(packRoot, name), "utf8"), content, `${name} changed on regeneration`);
  }
});
