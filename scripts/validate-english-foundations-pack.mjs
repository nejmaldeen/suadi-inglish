import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EXPECTED_COUNTS = {
  "vocabulary.json": 160,
  "phrases.json": 96,
  "dialogues.json": 24,
  "common-errors.json": 48,
  "pronunciation.json": 40,
  "idioms-proverbs.json": 16,
};
const MODULES = ["M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08"];
const LEVELS = ["A1", "A2", "B1"];
const EVIDENCE_STATUSES = new Set(["official_reference", "peer_reviewed", "authored_and_checked", "needs_expert_review"]);
const RUNTIME_STATUSES = new Set(["approved", "review_required", "excluded"]);
const originalReviewIds = new Set([
  "phrase-m08-010", "phrase-m08-011", "phrase-m08-012",
  ...MODULES.flatMap((module) => [1, 2].map((number) => `idiom-${module.toLowerCase()}-${String(number).padStart(3, "0")}`)),
]);

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};
const normalize = (text) => text.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const similarity = (a, b) => {
  const left = new Set(normalize(a).split(" ").filter(Boolean));
  const right = new Set(normalize(b).split(" ").filter(Boolean));
  const intersection = [...left].filter((word) => right.has(word)).length;
  return intersection / Math.max(1, Math.min(left.size, right.size));
};

export function validatePack(repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")) {
  const packRoot = path.join(repoRoot, "knowledge", "domain-packs", "english-foundations-v1");
  const parse = (name) => {
    const text = fs.readFileSync(path.join(packRoot, name), "utf8");
    return { text, data: JSON.parse(text) };
  };
  const manifestFile = parse("manifest.json");
  const manifest = manifestFile.data;
  const files = Object.fromEntries(Object.keys(EXPECTED_COUNTS).map((name) => [name, parse(name)]));
  const allItems = Object.values(files).flatMap(({ data }) => data);

  assert(manifest.english_variant === "en-US", "english_variant must be en-US");
  assert(manifest.pronunciation_target === "General American", "pronunciation_target must be General American");
  assert(manifest.counts.core_total === 384, "manifest core_total must be 384");
  for (const [name, expected] of Object.entries(EXPECTED_COUNTS)) {
    assert(Array.isArray(files[name].data), `${name} must contain an array`);
    assert(files[name].data.length === expected, `${name}: expected ${expected}, got ${files[name].data.length}`);
  }
  assert(allItems.length === 384, `expected 384 items, got ${allItems.length}`);

  const ids = allItems.map((item) => item.id);
  assert(new Set(ids).size === ids.length, "duplicate item ids found");
  const sourceIds = new Set(manifest.source_registry.map((source) => source.id));
  assert(sourceIds.size === manifest.source_registry.length, "duplicate source ids found");
  const idSet = new Set(ids);

  for (const item of allItems) {
    for (const key of ["id", "module", "cefr_level", "intent", "formality", "tags", "source_ids", "evidence_status", "evidence_note", "needs_native_review", "native_review_note", "runtime_status"]) {
      assert(Object.hasOwn(item, key), `${item.id}: missing ${key}`);
    }
    assert(MODULES.includes(item.module), `${item.id}: invalid module`);
    assert(LEVELS.includes(item.cefr_level), `${item.id}: invalid CEFR level`);
    assert(EVIDENCE_STATUSES.has(item.evidence_status), `${item.id}: invalid evidence_status`);
    assert(RUNTIME_STATUSES.has(item.runtime_status), `${item.id}: invalid runtime_status`);
    assert(item.source_ids.length > 0, `${item.id}: source_ids must not be empty`);
    for (const sourceId of item.source_ids) assert(sourceIds.has(sourceId), `${item.id}: broken source ${sourceId}`);
    if (item.needs_native_review) assert(item.runtime_status === "review_required", `${item.id}: native review requires review_required`);
    if (item.runtime_status === "review_required") assert(item.needs_native_review, `${item.id}: review_required must retain native-review flag`);
    assert(!(item.needs_native_review && item.runtime_status === "approved"), `${item.id}: review item cannot be approved`);
  }

  const reviewIds = new Set(allItems.filter((item) => item.needs_native_review).map((item) => item.id));
  for (const id of originalReviewIds) assert(reviewIds.has(id), `${id}: original review flag was removed`);
  assert(reviewIds.size === 19, `expected retained review set of 19, got ${reviewIds.size}`);

  const coreInstructional = allItems.filter((item) => !item.optional_enrichment);
  for (const moduleId of MODULES) {
    const levels = new Set(coreInstructional.filter((item) => item.module === moduleId).map((item) => item.cefr_level));
    for (const level of LEVELS) assert(levels.has(level), `${moduleId}: missing ${level} core instructional content`);
  }

  const phrases = files["phrases.json"].data;
  const phraseTexts = new Map();
  for (const phrase of phrases) {
    for (const key of ["display_text", "tts_text", "meaning_ar", "explanation_ar_saudi", "target_item_ids"]) assert(Object.hasOwn(phrase, key), `${phrase.id}: missing ${key}`);
    if (phrase.display_text !== phrase.tts_text) assert(phrase.tts_adjustment_reason, `${phrase.id}: TTS difference needs a reason`);
    const normalized = normalize(phrase.display_text);
    assert(!phraseTexts.has(normalized), `${phrase.id}: exact duplicate phrase with ${phraseTexts.get(normalized)}`);
    phraseTexts.set(normalized, phrase.id);
    for (const targetId of phrase.target_item_ids) assert(idSet.has(targetId) && targetId.startsWith("vocab-"), `${phrase.id}: invalid vocabulary target ${targetId}`);
  }
  for (let i = 0; i < phrases.length; i += 1) {
    for (let j = i + 1; j < phrases.length; j += 1) assert(similarity(phrases[i].display_text, phrases[j].display_text) < 0.9, `${phrases[i].id}/${phrases[j].id}: near-duplicate phrases`);
  }
  for (const moduleId of MODULES) {
    const levels = new Set(phrases.filter((item) => item.module === moduleId).map((item) => item.cefr_level));
    for (const level of LEVELS) assert(levels.has(level), `${moduleId}: phrases missing ${level}`);
  }

  const dialogues = files["dialogues.json"].data;
  for (const moduleId of MODULES) {
    const moduleDialogues = dialogues.filter((dialogue) => dialogue.module === moduleId);
    assert(moduleDialogues.length === 3, `${moduleId}: expected 3 dialogues`);
    assert(new Set(moduleDialogues.map((dialogue) => dialogue.intent)).size === 3, `${moduleId}: dialogue intents must differ`);
    for (const level of LEVELS) assert(moduleDialogues.filter((dialogue) => dialogue.cefr_level === level).length === 1, `${moduleId}: must have one ${level} dialogue`);
    for (let i = 0; i < moduleDialogues.length; i += 1) {
      for (let j = i + 1; j < moduleDialogues.length; j += 1) {
        const left = moduleDialogues[i].turns.map((turn) => normalize(turn.display_text));
        const right = new Set(moduleDialogues[j].turns.map((turn) => normalize(turn.display_text)));
        const overlap = left.filter((turn) => right.has(turn)).length / Math.max(1, Math.min(left.length, right.size));
        assert(overlap <= 0.5, `${moduleId}: dialogues repeat more than half their turns`);
      }
    }
  }
  for (const dialogue of dialogues) {
    assert(Array.isArray(dialogue.learning_outcomes) && dialogue.learning_outcomes.length >= 2, `${dialogue.id}: learning_outcomes required`);
    assert(Array.isArray(dialogue.target_item_ids) && dialogue.target_item_ids.length > 0, `${dialogue.id}: target_item_ids required`);
    assert(dialogue.turns.length >= 5, `${dialogue.id}: dialogue is too short`);
    for (const targetId of dialogue.target_item_ids) assert(idSet.has(targetId), `${dialogue.id}: invalid target ${targetId}`);
    for (const turn of dialogue.turns) {
      assert(turn.display_text && turn.tts_text, `${dialogue.id}: turn text missing`);
      if (turn.display_text !== turn.tts_text) assert(turn.tts_adjustment_reason, `${dialogue.id}: turn TTS difference needs reason`);
    }
  }

  const errors = files["common-errors.json"].data;
  for (const item of errors) {
    for (const key of ["error_type", "wrong", "correct", "explanation_ar", "corrective_feedback", "evidence_scope"]) assert(item[key], `${item.id}: missing ${key}`);
    assert(["speech", "writing", "both", "contrastive"].includes(item.evidence_scope), `${item.id}: invalid evidence_scope`);
    assert(item.wrong !== item.correct, `${item.id}: wrong and correct must differ`);
  }

  const pronunciation = files["pronunciation.json"].data;
  for (const item of pronunciation) {
    for (const key of ["ipa_en_us", "arpabet", "sound_focus", "target_words", "minimal_pairs", "saudi_learner_challenge", "coaching_tip_ar", "evidence_scope"]) assert(item[key]?.length ?? item[key], `${item.id}: missing ${key}`);
    assert(!/[ɜə]ː|əʊ/.test(item.ipa_en_us), `${item.id}: British-primary IPA token found`);
    assert(item.evidence_scope === "speech", `${item.id}: pronunciation evidence_scope must be speech`);
  }

  const expressions = files["idioms-proverbs.json"].data;
  for (const item of expressions) {
    for (const key of ["literal_meaning_ar", "actual_meaning_ar", "approximate_equivalent_ar", "when_to_use", "when_not_to_use", "cultural_difference"]) assert(item[key], `${item.id}: missing ${key}`);
    assert(item.optional_enrichment === true, `${item.id}: expressions must be optional_enrichment`);
    assert(item.runtime_status !== "approved", `${item.id}: optional reviewed expression cannot be approved by default`);
    assert(["A2", "B1"].includes(item.cefr_level), `${item.id}: expression must be directly supported at A2 or B1`);
  }

  const packText = [manifestFile.text, ...Object.values(files).map((file) => file.text)].join("\n");
  assert(!/\b(favourite|colour|city centre|programme|at the weekend)\b/i.test(packText), "unintended British English found");
  assert(!/Do you take card\?/i.test(packText), "banned card wording found");
  assert(!/\[(?:happy|sad|angry|excited|whisper|emotion)[^\]]*\]/i.test(packText), "emotion tag found");
  assert(!/(?:sk-[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,}|AKIA[A-Z0-9]{16})/.test(packText), "secret-shaped value found");
  assert(!/\b(?:Perplexity|Claude|Gemini)\b/i.test(packText), "external-tool report text found in pack");

  for (const [name, { data }] of Object.entries(files)) {
    const signatures = new Set(data.map((item) => [...item.source_ids].sort().join("+")));
    assert(signatures.size > 1, `${name}: every item uses the same source signature`);
  }

  const vocabularyIds = files["vocabulary.json"].data.map((item) => item.id);
  const phraseTargets = new Set(phrases.flatMap((item) => item.target_item_ids).filter((id) => id.startsWith("vocab-")));
  const dialogueTargets = new Set(dialogues.flatMap((item) => item.target_item_ids).filter((id) => id.startsWith("vocab-")));
  const metrics = {
    words_in_phrases: phraseTargets.size,
    words_in_dialogues: dialogueTargets.size,
    phrase_recycling_percent: Number(((phraseTargets.size / vocabularyIds.length) * 100).toFixed(2)),
    dialogue_recycling_percent: Number(((dialogueTargets.size / vocabularyIds.length) * 100).toFixed(2)),
    unused_in_phrases: vocabularyIds.filter((id) => !phraseTargets.has(id)),
    unused_in_dialogues: vocabularyIds.filter((id) => !dialogueTargets.has(id)),
  };
  assert(metrics.phrase_recycling_percent === 100, "all vocabulary must be linked from at least one phrase");
  assert(metrics.dialogue_recycling_percent === 100, "all vocabulary must be linked from at least one dialogue");

  const distribution = {};
  for (const [name, { data }] of Object.entries(files)) {
    distribution[name] = Object.fromEntries(MODULES.map((moduleId) => [moduleId, Object.fromEntries(LEVELS.map((level) => [level, data.filter((item) => item.module === moduleId && item.cefr_level === level).length]))]));
  }
  return { item_count: allItems.length, source_count: sourceIds.size, review_required_count: reviewIds.size, metrics, distribution };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = validatePack();
  console.log(JSON.stringify({ status: "VALID", ...result }, null, 2));
}


