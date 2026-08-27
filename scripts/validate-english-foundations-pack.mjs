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
const LIVE_TUTOR_STATUSES = new Set(["signed_off", "pending_native_review", "blocked"]);
// EXP-08A.1: the audited taxonomy. "grammar" is deliberately absent: it was the catch-all bucket
// QA-02 found attached to articles, agreement, word order and collocation alike.
const ERROR_TYPES = new Set([
  "copula-be", "redundant-be", "subject-verb-agreement", "subject-repetition", "article",
  "preposition", "collocation", "fixed-expression", "verb-complement", "question-formation",
  "indirect-question", "word-order", "adverb-position", "adverb-form", "degree-modifier",
  "existential-there", "uncountable-noun", "past-tense", "present-perfect", "literal-translation",
]);
// EXP-08A.1: person names used in the dialogues. A vocative is only counted when it is one of
// these, so appositives and place names cannot produce a false three-party reading.
const PERSON_NAMES = new Set(["Amal", "Faisal", "Nasser", "Nora", "Omar", "Sara", "Reem", "Ahmed", "Saad", "Noura", "Maha"]);
const IPA_VOWELS = ["aɪ", "aʊ", "ɔɪ", "eɪ", "oʊ", "ɝː", "ɜː", "iː", "uː", "ɑː", "ɔː", "ɚ", "ɝ", "æ", "ɑ", "ɔ", "ʊ", "ʌ", "ə", "ɪ", "i", "u", "e", "o", "a"];
// Irregular surface forms the textual-coverage measurement must recognise, so the metric is not
// quietly understated. Regular inflections are handled by rule.
const IRREGULAR_FORMS = {
  meet: ["met"], have: ["has", "had"], go: ["goes", "went"], take: ["took", "taken"],
  drive: ["drove", "driven"], buy: ["bought"], leave: ["left"], sleep: ["slept"],
  "wake up": ["wakes up", "woke up"], "get up": ["gets up", "got up"], understand: ["understood"],
  mean: ["means", "meant"], cost: ["costs"], spell: ["spells", "spelled"],
};

const originalReviewIds = new Set([
  "phrase-m08-010", "phrase-m08-011", "phrase-m08-012",
  ...MODULES.flatMap((module) => [1, 2].map((number) => `idiom-${module.toLowerCase()}-${String(number).padStart(3, "0")}`)),
]);

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};
const normalize = (text) => text.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

// EXP-08A.1 (QA-02 H-4): read an IPA string as a syllable sequence so it can be compared against
// the CMUdict ARPAbet line instead of being trusted on sight.
function readIpaSyllables(ipa) {
  const text = ipa.replace(/^\/|\/$/g, "");
  const syllables = [];
  let pendingStress = "none";
  let index = 0;
  while (index < text.length) {
    const character = text[index];
    if (character === "ˈ") { pendingStress = "primary"; index += 1; continue; }
    if (character === "ˌ") { pendingStress = "secondary"; index += 1; continue; }
    const vowel = IPA_VOWELS.find((candidate) => text.startsWith(candidate, index));
    if (vowel) {
      syllables.push(pendingStress);
      pendingStress = "none";
      index += vowel.length;
      continue;
    }
    index += 1;
  }
  return syllables;
}

function readArpabetSyllables(arpabet) {
  return arpabet.split(/\s+/).filter((phone) => /\d$/.test(phone)).map((phone) => {
    const digit = phone.slice(-1);
    return digit === "1" ? "primary" : digit === "2" ? "secondary" : "none";
  });
}

// EXP-08A.1 (QA-02 §16): does the headword really occur in this text, or is the link only a
// declared relationship? Regular inflection plus a small declared irregular table.
function textContainsWord(text, word) {
  const target = normalize(word);
  if (!target) return false;
  const candidates = new Set([target, `${target}s`, `${target}es`, `${target}ed`, `${target}d`, `${target}ing`]);
  if (target.endsWith("e")) {
    candidates.add(`${target.slice(0, -1)}ing`);
  }
  if (target.endsWith("y")) {
    candidates.add(`${target.slice(0, -1)}ies`);
  }
  for (const form of IRREGULAR_FORMS[target] ?? []) candidates.add(normalize(form));
  return [...candidates].some((form) => new RegExp(`(^| )${form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( |$)`).test(text));
}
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
  const itemById = new Map(allItems.map((item) => [item.id, item]));
  // EXP-08A: the original 19 must stay under review and stay out of the approved runtime, but
  // the set is allowed to grow when a stage finds an item that genuinely needs a human
  // decision. The old exact-19 assertion made honest escalation impossible.
  for (const id of originalReviewIds) assert(reviewIds.has(id), `${id}: original review flag was removed`);
  assert(reviewIds.size >= originalReviewIds.size, `review set shrank below the retained ${originalReviewIds.size}`);
  for (const id of originalReviewIds) {
    assert(itemById.get(id)?.runtime_status !== "approved", `${id}: original review item must stay out of approved runtime`);
  }

  // EXP-08A: an approved item may never point at content the runtime withholds. This is the
  // rule dialogue-m08-003 violated by reusing review_required M08 phrases.
  for (const item of allItems) {
    if (item.runtime_status !== "approved") continue;
    for (const targetId of item.target_item_ids ?? []) {
      const target = itemById.get(targetId);
      assert(target, `${item.id}: target ${targetId} does not exist`);
      assert(target.runtime_status === "approved", `${item.id}: approved item targets ${targetId} which is ${target.runtime_status}`);
    }
  }

  const coreInstructional = allItems.filter((item) => !item.optional_enrichment);
  for (const moduleId of MODULES) {
    const levels = new Set(coreInstructional.filter((item) => item.module === moduleId).map((item) => item.cefr_level));
    for (const level of LEVELS) assert(levels.has(level), `${moduleId}: missing ${level} core instructional content`);
  }

  // EXP-08A.1 (QA-02 BLOCKER B-2): example_ar must be a translation of that entry's own example,
  // never a template. Both the exact old placeholder and template reuse in general are banned.
  const vocabulary = files["vocabulary.json"].data;
  const exampleTranslations = new Map();
  for (const item of vocabulary) {
    for (const key of ["word", "example_en", "example_ar", "meaning_ar"]) assert(item[key], `${item.id}: missing ${key}`);
    assert(!/^مثال يوضح استعمال/.test(item.example_ar), `${item.id}: example_ar is still the generated placeholder`);
    assert(item.example_ar !== item.example_en, `${item.id}: example_ar must be Arabic, not a copy of the English`);
    assert(/[\u0600-\u06FF]/.test(item.example_ar), `${item.id}: example_ar must contain Arabic text`);
    assert(!/[A-Za-z]{3,}/.test(item.example_ar.replace(/[\u0600-\u06FF\s]/g, " ")), `${item.id}: example_ar must not carry untranslated English`);
    const seen = exampleTranslations.get(item.example_ar);
    assert(!seen, `${item.id}: example_ar is identical to ${seen}; a shared template is not a translation`);
    exampleTranslations.set(item.example_ar, item.id);
  }
  assert(exampleTranslations.size === vocabulary.length, "every vocabulary example needs its own Arabic translation");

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
  const isPureQuestionTurn = (text) => {
    const sentences = text.split(/(?<=[.?!])\s+/).map((part) => part.trim()).filter(Boolean);
    return sentences.length > 0 && sentences.every((sentence) => sentence.endsWith("?"));
  };
  for (const dialogue of dialogues) {
    assert(Array.isArray(dialogue.learning_outcomes) && dialogue.learning_outcomes.length >= 2, `${dialogue.id}: learning_outcomes required`);
    assert(Array.isArray(dialogue.target_item_ids) && dialogue.target_item_ids.length > 0, `${dialogue.id}: target_item_ids required`);
    assert(dialogue.turns.length >= 5, `${dialogue.id}: dialogue is too short`);
    // EXP-08A: an exchange this long stops being one coherent situation.
    assert(dialogue.turns.length <= 10, `${dialogue.id}: dialogue is too long to stay one situation`);
    assert(dialogue.situation, `${dialogue.id}: a dialogue must declare its situation`);
    for (const targetId of dialogue.target_item_ids) {
      assert(idSet.has(targetId), `${dialogue.id}: invalid target ${targetId}`);
      // EXP-08A: grounding stays inside the module the dialogue belongs to.
      assert(itemById.get(targetId).module === dialogue.module, `${dialogue.id}: target ${targetId} is outside ${dialogue.module}`);
    }
    for (const turn of dialogue.turns) {
      assert(turn.display_text && turn.tts_text, `${dialogue.id}: turn text missing`);
      if (turn.display_text !== turn.tts_text) assert(turn.tts_adjustment_reason, `${dialogue.id}: turn TTS difference needs reason`);
      // EXP-08A: the old generator appended this canned filler regardless of context.
      assert(turn.display_text !== "Thanks. That helps.", `${dialogue.id}: canned filler turn is back`);
    }
    const speakers = dialogue.turns.map((turn) => turn.speaker);
    assert(new Set(speakers).size === 2, `${dialogue.id}: a dialogue needs both roles`);
    for (let i = 2; i < speakers.length; i += 1) {
      assert(!(speakers[i] === speakers[i - 1] && speakers[i - 1] === speakers[i - 2]), `${dialogue.id}: three turns in a row from one speaker`);
    }
    // EXP-08A: two back-to-back turns that are nothing but questions mean the first one was
    // never answered. A question inside a turn that also answers is fine.
    for (let i = 1; i < dialogue.turns.length; i += 1) {
      const previous = dialogue.turns[i - 1];
      const current = dialogue.turns[i];
      assert(
        !(previous.speaker !== current.speaker && isPureQuestionTurn(previous.display_text) && isPureQuestionTurn(current.display_text)),
        `${dialogue.id}: turn ${i + 1} answers a question with only another question`,
      );
    }
  }
  // EXP-08A.1 (QA-02 H-1): dialogue-m01-002 had the teacher greet Faisal and then put a question
  // to a third person, Nasser, which Faisal answered in Nasser's voice. The schema has exactly two
  // speaker roles, so a scene with three participating identities cannot be performed. A speaker
  // addressing two different people by name is the objective signature of that defect.
  for (const dialogue of dialogues) {
    for (const speaker of ["teacher", "learner"]) {
      const addressed = new Set();
      for (const turn of dialogue.turns.filter((candidate) => candidate.speaker === speaker)) {
        const text = turn.display_text;
        for (const pattern of [/,\s*([A-Z][a-z]{2,})\s*[.!?,]/g, /(?:^|[.!?]\s+)([A-Z][a-z]{2,}),\s/g]) {
          for (const match of text.matchAll(pattern)) {
            if (PERSON_NAMES.has(match[1])) addressed.add(match[1]);
          }
        }
      }
      assert(
        addressed.size <= 1,
        `${dialogue.id}: the ${speaker} addresses ${[...addressed].join(" and ")} by name, which needs more than the two available speaker roles`,
      );
    }
  }

  // EXP-08A: the exact confirmed QA-01 incoherence in the first dialogue.
  const firstDialogue = dialogues.find((dialogue) => dialogue.id === "dialogue-m01-001");
  if (firstDialogue) {
    const texts = firstDialogue.turns.map((turn) => turn.display_text);
    const askedOrigin = texts.indexOf("Where are you from?");
    assert(
      askedOrigin === -1 || texts[askedOrigin + 1] !== "Good morning. I live in Riyadh.",
      "dialogue-m01-001: origin question is still answered with an unrelated greeting",
    );
  }

  const errors = files["common-errors.json"].data;
  for (const item of errors) {
    for (const key of ["error_type", "wrong", "correct", "explanation_ar", "corrective_feedback", "evidence_scope"]) assert(item[key], `${item.id}: missing ${key}`);
    assert(["speech", "writing", "both", "contrastive"].includes(item.evidence_scope), `${item.id}: invalid evidence_scope`);
    assert(item.wrong !== item.correct, `${item.id}: wrong and correct must differ`);
    // EXP-08A: a correction is only usable live if it points at what actually teaches it.
    assert(Array.isArray(item.target_item_ids), `${item.id}: target_item_ids must be an array`);
    if (item.runtime_status === "approved") {
      assert(item.target_item_ids.length > 0, `${item.id}: an approved common error needs grounding links`);
      for (const targetId of item.target_item_ids) {
        const target = itemById.get(targetId);
        assert(target, `${item.id}: unknown grounding target ${targetId}`);
        assert(target.module === item.module, `${item.id}: grounding target ${targetId} is outside module ${item.module}`);
        assert(target.runtime_status === "approved", `${item.id}: grounding target ${targetId} is ${target.runtime_status}`);
      }
    } else {
      // EXP-08A: holding an error back is allowed, but the reason must be written down.
      assert(item.native_review_note, `${item.id}: a review-required error must document why`);
    }
    // EXP-08A: word-order-only pair that is not reliably wrong (QA-01 BLOCKER on error-m08-005).
    assert(
      !(normalize(item.wrong) === "finished already" && normalize(item.correct) === "already finished"),
      `${item.id}: bare finished-already correction is misleading, both orders can be correct`,
    );
    // EXP-08A: adverb placement must not be presented as an absolute rule (QA-01 on error-m03-001).
    if (normalize(item.wrong) === "i wake up usually") {
      throw new Error(`${item.id}: end-position 'usually' is not categorically ungrammatical`);
    }
    // EXP-08A.1 (QA-02 BLOCKER B-1).
    assert(ERROR_TYPES.has(item.error_type), `${item.id}: ${item.error_type} is outside the audited taxonomy`);
    assert(item.error_type !== "grammar", `${item.id}: "grammar" is the catch-all bucket QA-02 rejected`);
    assert(item.corrective_feedback.includes(item.correct), `${item.id}: corrective feedback must show the actual correction`);
    assert(item.explanation_ar.length >= 40, `${item.id}: explanation_ar is too short to explain this example`);
    if (item.runtime_status === "approved") {
      assert(item.grounding_note, `${item.id}: an approved error must record how its links relate to the correction`);
    }
  }

  // EXP-08A.1 (QA-02 BLOCKER B-1): before this stage explanation_ar came from a per-type
  // boilerplate table, so unrelated examples shared one text. Each explanation must now be unique.
  const explanationOwners = new Map();
  for (const item of errors) {
    const previous = explanationOwners.get(item.explanation_ar);
    assert(!previous, `${item.id}: shares its explanation_ar with ${previous}; a boilerplate is not an explanation`);
    explanationOwners.set(item.explanation_ar, item.id);
  }

  // EXP-08A.1 (QA-02 HIGH H-7/H-8/H-9): the confirmed semantic-grounding defects. Each entry names
  // a link that must be present because it is the item that really practises the correction, and
  // links that must not come back because they were topic overlap only.
  const groundingExpectations = {
    "error-m02-001": { required: ["phrase-m02-007"], forbidden: ["vocab-m02-014"] },
    "error-m02-005": { required: ["vocab-m02-006"], forbidden: ["vocab-m02-008"] },
    "error-m03-002": { required: ["vocab-m03-006"], forbidden: ["vocab-m03-010"] },
    "error-m03-006": { required: ["dialogue-m03-003"], forbidden: ["vocab-m03-020", "phrase-m03-012"] },
    "error-m04-004": { required: ["vocab-m04-013", "phrase-m04-003"], forbidden: ["phrase-m04-004"] },
    "error-m04-005": { required: ["phrase-m04-010"], forbidden: ["vocab-m04-012"] },
    "error-m07-005": { required: ["vocab-m07-014"], forbidden: ["phrase-m07-005"] },
    "error-m08-002": { required: ["vocab-m08-020"], forbidden: ["vocab-m08-006", "phrase-m08-004"] },
    "error-m08-004": { required: ["dialogue-m08-002"], forbidden: ["phrase-m08-002"] },
    "error-m08-005": { required: ["dialogue-m08-002"], forbidden: ["vocab-m08-008"] },
  };
  for (const [id, expectation] of Object.entries(groundingExpectations)) {
    const item = itemById.get(id);
    assert(item, `${id}: missing from the pack`);
    for (const required of expectation.required) {
      assert(item.target_item_ids.includes(required), `${id}: lost its real grounding link ${required}`);
    }
    for (const forbidden of expectation.forbidden) {
      assert(!item.target_item_ids.includes(forbidden), `${id}: topic-only link ${forbidden} is back`);
    }
  }

  const pronunciation = files["pronunciation.json"].data;
  for (const item of pronunciation) {
    for (const key of ["ipa_en_us", "arpabet", "sound_focus", "target_words", "saudi_learner_challenge", "coaching_tip_ar", "evidence_scope"]) assert(item[key]?.length ?? item[key], `${item.id}: missing ${key}`);
    // EXP-08A: `minimal_pairs` may now be empty, because not every drill is a minimal pair.
    // A drill still has to exist, and a stress comparison must not be labelled a minimal pair.
    for (const key of ["minimal_pairs", "contrast_drills", "stress_drills"]) assert(Array.isArray(item[key]), `${item.id}: ${key} must be an array`);
    const drillCount = item.minimal_pairs.length + item.contrast_drills.length + item.stress_drills.length;
    assert(drillCount > 0, `${item.id}: needs at least one drill`);
    if (/stress/i.test(item.sound_focus)) {
      assert(item.minimal_pairs.length === 0, `${item.id}: a stress focus must not present its contrast as a minimal pair`);
      assert(item.stress_drills.length > 0, `${item.id}: a stress focus needs a stress drill`);
    }
    assert(!/əʊ/.test(item.ipa_en_us), `${item.id}: British-primary IPA token found`);
    assert(item.evidence_scope === "speech", `${item.id}: pronunciation evidence_scope must be speech`);

    // EXP-08A.1 (QA-02 H-4): IPA and ARPAbet must describe the same word. QA-02 found entries
    // where they disagreed on the number of syllables or on which one carries the stress.
    const ipaSyllables = readIpaSyllables(item.ipa_en_us);
    const arpabetSyllables = readArpabetSyllables(item.arpabet);
    assert(
      ipaSyllables.length === arpabetSyllables.length,
      `${item.id}: IPA ${item.ipa_en_us} has ${ipaSyllables.length} syllables but ARPAbet ${item.arpabet} has ${arpabetSyllables.length}`,
    );
    const ipaPrimary = ipaSyllables.indexOf("primary");
    const arpabetPrimary = arpabetSyllables.indexOf("primary");
    if (ipaPrimary !== -1) {
      assert(
        ipaPrimary === arpabetPrimary,
        `${item.id}: IPA stresses syllable ${ipaPrimary + 1} but ARPAbet stresses syllable ${arpabetPrimary + 1}`,
      );
    }
    assert(Array.isArray(item.ipa_variants), `${item.id}: ipa_variants must be an array`);
    assert(!item.ipa_variants.includes(item.ipa_en_us), `${item.id}: a variant must differ from the primary transcription`);

    // EXP-08A.1 (QA-02 H-5/H-6): a drill must train the target word itself, or a sound the target
    // word actually contains. QA-02 found stress drills on entirely different words.
    const drills = [...item.minimal_pairs, ...item.contrast_drills, ...item.stress_drills];
    const drillsTheWord = drills.some((drill) => drill.toLowerCase().includes(item.word.toLowerCase()));
    const focusSymbols = [...item.sound_focus.matchAll(/\/([^/]+)\//g)].map((match) => match[1]);
    const drillsAContainedSound = focusSymbols.length > 0
      && focusSymbols.some((symbol) => item.ipa_en_us.includes(symbol));
    assert(
      drillsTheWord || drillsAContainedSound,
      `${item.id}: the drill trains neither "${item.word}" nor a sound its transcription contains`,
    );
  }

  // EXP-08A.1: the exact IPA/ARPAbet contradictions QA-02 confirmed by hand must not return.
  const pronunciationById = new Map(pronunciation.map((item) => [item.id, item]));
  assert(pronunciationById.get("pronunciation-m05-001").arpabet.endsWith("EY2"), "Wednesday's ARPAbet must end in the /eɪ/ its IPA declares");
  assert(pronunciationById.get("pronunciation-m05-002").ipa_en_us === "/ˈaʊ.ɚ/", "hour must be transcribed as two syllables, matching AW1 ER0");
  assert(!/ɪt\/$/.test(pronunciationById.get("pronunciation-m05-003").ipa_en_us), "minute's IPA must match the AH0 in its ARPAbet");
  assert(!/ɪs\/$/.test(pronunciationById.get("pronunciation-m06-005").ipa_en_us), "service's IPA must match the AH0 in its ARPAbet");

  const expressions = files["idioms-proverbs.json"].data;
  for (const item of expressions) {
    for (const key of ["literal_meaning_ar", "actual_meaning_ar", "approximate_equivalent_ar", "when_to_use", "when_not_to_use", "cultural_difference"]) assert(item[key], `${item.id}: missing ${key}`);
    assert(item.optional_enrichment === true, `${item.id}: expressions must be optional_enrichment`);
    assert(item.runtime_status !== "approved", `${item.id}: optional reviewed expression cannot be approved by default`);
    assert(["A2", "B1"].includes(item.cefr_level), `${item.id}: expression must be directly supported at A2 or B1`);
  }

  const packText = [manifestFile.text, ...Object.values(files).map((file) => file.text)].join("\n");
  assert(!/\b(favourite|colour|city centre|programme|at the weekend)\b/i.test(packText), "unintended British English found");
  // EXP-08A regression guards. These are the exact defects QA-01 confirmed by hand. They stop
  // a known bad string from coming back; they are not evidence that the rest of the pack reads
  // naturally to a native speaker, which only human review can establish.
  const bannedFragments = [
    "Goodbye for now. Could you spell your name?",
    "I sometimes make the journey to work by bus.",
    "Why did it change? Because the time changed.",
    "The service was helpful.",
    "Are you married or single?",
    "I need a return ticket.",
    "I wake up usually.",
  ];
  for (const fragment of bannedFragments) {
    assert(!packText.includes(fragment), `QA-01 regression: banned text is back — ${fragment}`);
  }
  assert(!/Do you take card\?/i.test(packText), "banned card wording found");
  assert(!/\[(?:happy|sad|angry|excited|whisper|emotion)[^\]]*\]/i.test(packText), "emotion tag found");
  assert(!/(?:sk-[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,}|AKIA[A-Z0-9]{16})/.test(packText), "secret-shaped value found");
  assert(!/\b(?:Perplexity|Claude|Gemini)\b/i.test(packText), "external-tool report text found in pack");

  for (const [name, { data }] of Object.entries(files)) {
    const signatures = new Set(data.map((item) => [...item.source_ids].sort().join("+")));
    assert(signatures.size > 1, `${name}: every item uses the same source signature`);
  }

  // -------------------------------------------------------------------------------------------
  // EXP-08A.1 (QA-02 §16): the old metric was called "recycling" and counted target_item_ids, so a
  // word could be reported as recycled into a dialogue that never says it. QA-02 confirmed four
  // such claims. The measurement is now split, and each half is named for exactly what it counts:
  //
  //   linked_word_coverage   — a declared teaching link (an id in target_item_ids).
  //   textual_word_coverage  — the headword really occurs in the teaching text.
  //
  // Only the linked union is enforced, because a link can be a legitimate functional relationship
  // (phrase-m06-004 asks for a colour without saying "color"). The textual figure is reported so
  // the gap between the two is visible rather than hidden behind one flattering number.
  const vocabularyItems = files["vocabulary.json"].data;
  const vocabularyIds = vocabularyItems.map((item) => item.id);
  const wordById = new Map(vocabularyItems.map((item) => [item.id, item.word]));
  const percent = (count) => Number(((count / vocabularyIds.length) * 100).toFixed(2));

  const phraseLinks = new Set(phrases.flatMap((item) => item.target_item_ids).filter((id) => id.startsWith("vocab-")));
  const dialogueLinks = new Set(dialogues.flatMap((item) => item.target_item_ids).filter((id) => id.startsWith("vocab-")));
  const linkedAnywhere = new Set([...phraseLinks, ...dialogueLinks]);

  const phraseCorpus = phrases.map((item) => normalize(item.display_text));
  const dialogueCorpus = dialogues.map((item) => normalize(item.turns.map((turn) => turn.display_text).join(" ")));
  const occursIn = (corpus, id) => corpus.some((text) => textContainsWord(text, wordById.get(id)));
  const phraseTextIds = vocabularyIds.filter((id) => occursIn(phraseCorpus, id));
  const dialogueTextIds = vocabularyIds.filter((id) => occursIn(dialogueCorpus, id));
  const textualAnywhere = new Set([...phraseTextIds, ...dialogueTextIds]);

  const metrics = {
    linked_word_coverage: {
      definition: "A vocabulary id is counted when an approved phrase or dialogue names it in target_item_ids. This measures declared teaching links only; it is not a claim that the word appears in the text.",
      words_linked_from_phrases: phraseLinks.size,
      words_linked_from_dialogues: dialogueLinks.size,
      words_linked_anywhere: linkedAnywhere.size,
      phrase_link_percent: percent(phraseLinks.size),
      dialogue_link_percent: percent(dialogueLinks.size),
      instructional_link_percent: percent(linkedAnywhere.size),
      unlinked_in_phrases: vocabularyIds.filter((id) => !phraseLinks.has(id)),
      unlinked_in_dialogues: vocabularyIds.filter((id) => !dialogueLinks.has(id)),
      unlinked_anywhere: vocabularyIds.filter((id) => !linkedAnywhere.has(id)),
    },
    textual_word_coverage: {
      definition: "A vocabulary id is counted when its headword actually occurs in the text of a phrase or dialogue, allowing regular inflection and a declared irregular-form table.",
      words_in_phrase_text: phraseTextIds.length,
      words_in_dialogue_text: dialogueTextIds.length,
      words_in_any_text: textualAnywhere.size,
      phrase_text_percent: percent(phraseTextIds.length),
      dialogue_text_percent: percent(dialogueTextIds.length),
      instructional_text_percent: percent(textualAnywhere.size),
      linked_but_never_said: vocabularyIds.filter((id) => linkedAnywhere.has(id) && !textualAnywhere.has(id)),
    },
  };

  // EXP-08A: every word still needs at least one real instructional application, but it no longer
  // has to appear in BOTH a phrase and a dialogue. Requiring 100% dialogue coverage is what forced
  // words into dialogues that did not need them and produced the stuffed exchanges QA-01 flagged.
  assert(
    metrics.linked_word_coverage.instructional_link_percent === 100,
    `every word needs a phrase or dialogue application; missing: ${metrics.linked_word_coverage.unlinked_anywhere.join(", ")}`,
  );
  // EXP-08A.1: the reported metric names must keep matching what they measure. If a "textual"
  // figure could ever be produced without reading the text, the honesty fix would have been undone.
  assert(
    metrics.textual_word_coverage.words_in_any_text <= metrics.linked_word_coverage.words_linked_anywhere,
    "textual coverage cannot exceed linked coverage; the two metrics are measuring the same thing again",
  );

  // EXP-08A.1 (QA-02 §17): recycled_in used to hold module prefixes such as "dialogue-m01" that
  // resolve to nothing. Every entry must now be a real id that really points back at this item.
  for (const item of [...vocabularyItems, ...phrases]) {
    assert(Array.isArray(item.recycled_in), `${item.id}: recycled_in must be an array`);
    for (const reference of item.recycled_in) {
      const referrer = itemById.get(reference);
      assert(referrer, `${item.id}: recycled_in points at ${reference}, which is not an item id`);
      assert(
        (referrer.target_item_ids ?? []).includes(item.id),
        `${item.id}: recycled_in claims ${reference} uses it, but that item does not target it`,
      );
    }
  }

  // -------------------------------------------------------------------------------------------
  // EXP-08A.1 (QA-02 GOVERNANCE BLOCKER G-1): the native-signoff gate has to live in the data.
  const liveTutorEligible = [];
  for (const item of allItems) {
    assert(LIVE_TUTOR_STATUSES.has(item.live_tutor_review_status), `${item.id}: invalid live_tutor_review_status`);
    assert(item.live_tutor_review_note, `${item.id}: the live-tutor status needs a written reason`);
    if (item.runtime_status === "review_required") {
      assert(item.live_tutor_review_status === "blocked", `${item.id}: a withheld item cannot be anything but blocked for live tutoring`);
    }
    if (item.runtime_status === "approved" && item.live_tutor_review_status === "signed_off") liveTutorEligible.push(item.id);
  }
  // A pending or blocked item must never be treated as live-tutor eligible. With nothing signed
  // off, a live-tutor gate built on this rule fails closed, which is the intended default.
  for (const item of allItems) {
    if (item.live_tutor_review_status !== "signed_off") {
      assert(!liveTutorEligible.includes(item.id), `${item.id}: pending or blocked content must not be live-tutor eligible`);
    }
  }
  // The 24 dialogues EXP-08A rewrote are the specific items QA-02 found presented as settled.
  for (const dialogue of dialogues) {
    assert(
      dialogue.live_tutor_review_status === "pending_native_review",
      `${dialogue.id}: a dialogue rewritten by the generator cannot be live-tutor approved without a native read`,
    );
    assert(dialogue.runtime_status === "approved", `${dialogue.id}: the internal deterministic runtime still needs this dialogue`);
  }
  assert(
    manifest.review_gate.signed_off_count === liveTutorEligible.length,
    "the manifest's signed-off count must match the data",
  );
  assert(manifest.review_gate.native_signoff_complete === false, "no native reviewer has signed this pack off");
  assert(manifest.review_gate.live_tutor_enabled === false, "live tutoring cannot be enabled while content is pending native signoff");
  assert(liveTutorEligible.length === 0, "EXP-08A.1 must not claim any item is native-approved");

  // -------------------------------------------------------------------------------------------
  // EXP-08A.1 (QA-02 §18): the manifest must describe the pack it actually ships.
  assert(manifest.stage === "EXP-08A.1", `manifest stage is stale: ${manifest.stage}`);
  assert(manifest.stage !== "EXP-06A.1" && manifest.version !== "1.1.0", "manifest still carries the EXP-06A.1 identity");
  assert(manifest.scope !== "evidence-harmonization-content-schema-validation-only", "manifest scope is stale");
  assert(Array.isArray(manifest.stage_history) && manifest.stage_history.length >= 3, "manifest must record how it got here");
  for (const claim of ["native-reviewed", "live-tutor-approved", "production-ready"]) {
    assert(manifest.not_claimed.includes(claim), `the manifest must keep disclaiming "${claim}"`);
  }
  for (const [name, expected] of Object.entries(EXPECTED_COUNTS)) {
    const key = name.replace(".json", "").replace(/-/g, "_");
    assert(manifest.counts[key] === expected, `manifest counts.${key} must be derived from the data`);
  }

  // -------------------------------------------------------------------------------------------
  // EXP-08A.1 (QA-02 §15): M08/B1 scarcity is a fact about the pack, and it must be visible here
  // rather than smoothed over by the composer's supporting-review backfill.
  const exactLevel = (moduleId, level, prefix) => allItems.filter((item) =>
    item.module === moduleId && item.cefr_level === level && item.id.startsWith(prefix) && item.runtime_status === "approved");
  const m08b1 = {
    phrases: exactLevel("M08", "B1", "phrase-").length,
    common_errors: exactLevel("M08", "B1", "error-").length,
    vocabulary: exactLevel("M08", "B1", "vocab-").length,
    dialogues: exactLevel("M08", "B1", "dialogue-").length,
    pronunciation: exactLevel("M08", "B1", "pronunciation-").length,
  };
  assert(
    m08b1.phrases === 0 && m08b1.common_errors === 0,
    "M08/B1 scarcity changed; the recorded live-tutor block for that context must be updated to match",
  );

  const distribution = {};
  for (const [name, { data }] of Object.entries(files)) {
    distribution[name] = Object.fromEntries(MODULES.map((moduleId) => [moduleId, Object.fromEntries(LEVELS.map((level) => [level, data.filter((item) => item.module === moduleId && item.cefr_level === level).length]))]));
  }
  return {
    item_count: allItems.length,
    source_count: sourceIds.size,
    review_required_count: reviewIds.size,
    live_tutor_gate: {
      signed_off: liveTutorEligible.length,
      pending_native_review: allItems.filter((item) => item.live_tutor_review_status === "pending_native_review").length,
      blocked: allItems.filter((item) => item.live_tutor_review_status === "blocked").length,
      live_tutor_enabled: manifest.review_gate.live_tutor_enabled,
    },
    exact_level_scarcity: { "M08/B1": m08b1 },
    metrics,
    distribution,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = validatePack();
  console.log(JSON.stringify({ status: "VALID", ...result }, null, 2));
}


