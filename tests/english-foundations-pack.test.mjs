import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validatePack } from "../scripts/validate-english-foundations-pack.mjs";
import { getLiveTutorGateSummary, isLiveTutorEligible } from "../lib/knowledge/runtime.ts";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packRoot = path.join(repoRoot, "knowledge", "domain-packs", "english-foundations-v1");
const read = (name) => JSON.parse(fs.readFileSync(path.join(packRoot, name), "utf8"));

const vocabulary = read("vocabulary.json");
const phrases = read("phrases.json");
const dialogues = read("dialogues.json");
const commonErrors = read("common-errors.json");
const pronunciation = read("pronunciation.json");
const expressions = read("idioms-proverbs.json");
const manifest = read("manifest.json");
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

test("EXP-08A.1 coverage metrics are named for what they actually measure", () => {
  const result = validatePack();
  const linked = result.metrics.linked_word_coverage;
  const textual = result.metrics.textual_word_coverage;

  // Every word keeps at least one real application across phrases OR dialogues. Dialogue coverage
  // is deliberately not pinned at 100%: forcing it is what stuffed the dialogues in the first place.
  assert.equal(linked.instructional_link_percent, 100);
  assert.deepEqual(linked.unlinked_anywhere, []);
  assert.ok(linked.dialogue_link_percent < 100, "dialogues should no longer carry every word");

  // QA-02 §16: the old single "recycling" number counted target_item_ids while being read as
  // "the word is used". The two measurements are now separate and must not collapse back into one.
  assert.notEqual(linked.definition, textual.definition);
  assert.match(linked.definition, /declared teaching links/);
  assert.match(textual.definition, /actually occurs in the text/);
  assert.ok(textual.words_in_any_text <= linked.words_linked_anywhere);
  assert.ok(textual.instructional_text_percent < linked.instructional_link_percent,
    "if the textual figure ever equalled the linked one, the honesty split would have been undone");

  // The remaining gap is declared, not hidden: these words are taught by a phrase that performs
  // their function without naming them ("Do you have this size in blue?" for "color").
  assert.deepEqual(textual.linked_but_never_said, ["vocab-m01-013", "vocab-m02-014", "vocab-m06-007"]);

  // The four claims QA-02 confirmed as metadata-only are gone.
  assert.ok(!itemById.get("dialogue-m02-002").target_item_ids.includes("vocab-m02-014"));
  assert.ok(!itemById.get("dialogue-m02-002").target_item_ids.includes("phrase-m02-007"));
  assert.ok(!itemById.get("dialogue-m06-002").target_item_ids.includes("vocab-m06-007"));
  assert.ok(!itemById.get("dialogue-m04-003").target_item_ids.includes("phrase-m04-005"));

  // No dialogue target is padding: each must be an id the dialogue's own module owns.
  for (const dialogue of dialogues) {
    for (const targetId of dialogue.target_item_ids) {
      assert.equal(itemById.get(targetId).module, dialogue.module);
    }
  }
});

test("EXP-08A.1 recycled_in resolves to real items that really point back", () => {
  // QA-02 §17: these used to be module prefixes such as "dialogue-m01" that resolve to nothing.
  for (const item of [...vocabulary, ...phrases]) {
    assert.ok(Array.isArray(item.recycled_in), `${item.id} lost recycled_in`);
    for (const reference of item.recycled_in) {
      const referrer = itemById.get(reference);
      assert.ok(referrer, `${item.id}: recycled_in points at unknown ${reference}`);
      assert.ok(referrer.target_item_ids.includes(item.id), `${reference} does not actually use ${item.id}`);
    }
    assert.ok(!item.recycled_in.some((reference) => /^(phrase|dialogue)-m0\d$/.test(reference)),
      `${item.id} still carries an unresolvable module prefix`);
  }
});

test("EXP-08A.1 every vocabulary example carries its own Arabic translation", () => {
  // QA-02 BLOCKER B-2: all 160 example_ar values were one generated placeholder.
  const seen = new Map();
  for (const item of vocabulary) {
    assert.ok(item.example_ar, `${item.id} has no example_ar`);
    assert.ok(!/^مثال يوضح استعمال/.test(item.example_ar), `${item.id} still has the placeholder`);
    assert.ok(/[\u0600-\u06FF]/.test(item.example_ar), `${item.id} example_ar must be Arabic`);
    assert.ok(!seen.has(item.example_ar), `${item.id} shares its example_ar with ${seen.get(item.example_ar)}`);
    seen.set(item.example_ar, item.id);
  }
  assert.equal(seen.size, 160, "160 examples need 160 distinct translations");
  // Spot-check that the Arabic translates the English rather than describing the word.
  assert.equal(itemById.get("vocab-m01-012").example_ar, "الرياض مدينة كبيرة.");
  assert.equal(itemById.get("vocab-m07-011").example_ar, "أحتاج تذكرة ذهاب وعودة.");
});

test("EXP-08A.1 all 48 common errors explain their own example", () => {
  // QA-02 BLOCKER B-1: error_type came from a regex and explanation_ar from a per-type template,
  // so an approved item could explain a rule unrelated to its own wrong/correct pair.
  const explanations = new Map();
  for (const item of commonErrors) {
    assert.notEqual(item.error_type, "grammar", `${item.id} is still in the catch-all bucket`);
    assert.ok(!explanations.has(item.explanation_ar), `${item.id} reuses the explanation of ${explanations.get(item.explanation_ar)}`);
    explanations.set(item.explanation_ar, item.id);
    assert.ok(item.corrective_feedback.includes(item.correct), `${item.id} feedback must show the real correction`);
    if (item.runtime_status === "approved") {
      assert.ok(item.grounding_note, `${item.id} must record how its links relate to the correction`);
    }
  }
  assert.equal(explanations.size, 48);

  // The specific phenomena QA-02 named, each now typed for what the example really shows.
  const expectedTypes = {
    "error-m05-001": "preposition", "error-m05-004": "article", "error-m06-003": "collocation",
    "error-m06-005": "degree-modifier", "error-m07-001": "article", "error-m07-003": "adverb-form",
    "error-m07-005": "fixed-expression", "error-m08-001": "collocation", "error-m08-004": "word-order",
    "error-m02-003": "existential-there", "error-m03-004": "collocation", "error-m07-006": "uncountable-noun",
    "error-m02-002": "subject-verb-agreement", "error-m03-002": "subject-verb-agreement",
  };
  for (const [id, type] of Object.entries(expectedTypes)) {
    assert.equal(itemById.get(id).error_type, type, `${id} must be typed as ${type}`);
  }
});

test("EXP-08A.1 common-error grounding points at items that practise the correction", () => {
  // QA-02 H-7/H-8/H-9: topic overlap is not grounding.
  const expectations = {
    "error-m02-001": { required: ["phrase-m02-007"], forbidden: ["vocab-m02-014"] },
    "error-m02-005": { required: ["vocab-m02-006"], forbidden: ["vocab-m02-008"] },
    "error-m03-002": { required: ["vocab-m03-006"], forbidden: [] },
    "error-m04-005": { required: ["phrase-m04-010"], forbidden: ["vocab-m04-012"] },
    "error-m08-002": { required: ["vocab-m08-020"], forbidden: ["vocab-m08-006", "phrase-m08-004"] },
    "error-m08-004": { required: ["dialogue-m08-002"], forbidden: ["phrase-m08-002"] },
  };
  for (const [id, expectation] of Object.entries(expectations)) {
    const item = itemById.get(id);
    for (const required of expectation.required) assert.ok(item.target_item_ids.includes(required), `${id} lost ${required}`);
    for (const forbidden of expectation.forbidden) assert.ok(!item.target_item_ids.includes(forbidden), `${id} regained ${forbidden}`);
  }
  // error-m03-002 corrects third-person -s, so it must link to an item that really inflects for it.
  assert.match(itemById.get("vocab-m03-006").example_en, /arrives/);
});

test("EXP-08A.1 the native-signoff gate lives in the data and fails closed", () => {
  // QA-02 GOVERNANCE BLOCKER G-1: the debt existed only in the handoff, so nothing could act on it.
  const gate = getLiveTutorGateSummary();
  assert.equal(gate.live_tutor_enabled, false);
  assert.equal(gate.signed_off_count, 0, "EXP-08A.1 must not claim any item is native-approved");
  assert.equal(gate.blocked_count, 21);
  assert.equal(gate.pending_native_review_count + gate.blocked_count, 384);

  for (const item of allItems) {
    assert.ok(["signed_off", "pending_native_review", "blocked"].includes(item.live_tutor_review_status));
    assert.ok(item.live_tutor_review_note, `${item.id} needs a written reason for its live status`);
    assert.equal(isLiveTutorEligible(item), false, `${item.id} must not be live-tutor eligible yet`);
    if (item.runtime_status === "review_required") assert.equal(item.live_tutor_review_status, "blocked");
  }

  // The 24 rewritten dialogues stay usable by the internal deterministic runtime — otherwise the
  // lesson composer could not be tested at all — while being explicitly pending a native read.
  for (const dialogue of dialogues) {
    assert.equal(dialogue.runtime_status, "approved", `${dialogue.id} must stay testable internally`);
    assert.equal(dialogue.live_tutor_review_status, "pending_native_review");
  }
  // runtime_status is not, and must never be presented as, a native-approval claim.
  assert.match(manifest.review_gate.runtime_status_meaning, /NOT a claim/);
  assert.equal(manifest.review_gate.native_signoff_complete, false);
});

test("EXP-08A.1 the three withheld M08 phrases give item-specific reasons", () => {
  // QA-02 GOVERNANCE BLOCKER G-2: they shared one rationale that applied to all 96 phrases.
  const notes = ["phrase-m08-010", "phrase-m08-011", "phrase-m08-012"].map((id) => {
    const item = itemById.get(id);
    assert.equal(item.runtime_status, "review_required", `${id} must stay under review`);
    return item.native_review_note;
  });
  assert.equal(new Set(notes).size, 3, "each phrase needs its own reason");
  assert.match(notes[0], /practical idea|workable/, "m08-010 is a collocation/naturalness question");
  assert.match(notes[1], /ناطق أصلي en-US/, "m08-011 needs a native naturalness signoff");
  assert.match(notes[2], /B1|CEFR/, "m08-012 is a level and source-strength question");
});

test("EXP-08A.1 dialogue-m01-002 is a coherent two-party scene", () => {
  // QA-02 H-1: the teacher used to address Nasser, and Faisal answered as Nasser.
  const dialogue = itemById.get("dialogue-m01-002");
  const texts = dialogue.turns.map((turn) => turn.display_text);
  assert.ok(!texts.some((text) => /Nice to meet you, Nasser/.test(text)), "the third party is addressed again");
  const names = ["Amal", "Faisal", "Nasser", "Nora", "Omar"];
  for (const speaker of ["teacher", "learner"]) {
    const addressed = new Set();
    for (const turn of dialogue.turns.filter((candidate) => candidate.speaker === speaker)) {
      for (const pattern of [/,\s*([A-Z][a-z]{2,})\s*[.!?,]/g, /(?:^|[.!?]\s+)([A-Z][a-z]{2,}),\s/g]) {
        for (const match of turn.display_text.matchAll(pattern)) if (names.includes(match[1])) addressed.add(match[1]);
      }
    }
    assert.ok(addressed.size <= 1, `the ${speaker} addresses ${[...addressed].join(" and ")}`);
  }
  assert.equal(new Set(dialogue.turns.map((turn) => turn.speaker)).size, 2);
});

test("EXP-08A.1 the spoken-register fixes QA-02 named are in place", () => {
  // Regression guards over confirmed stilted lines. They do not establish that the rest of the
  // pack reads naturally to a native speaker — that is exactly what is still pending.
  const dialogueText = dialogues.flatMap((item) => item.turns.map((turn) => turn.display_text));
  for (const stilted of [
    "Welcome. It's a big city.",
    "Please say hello back.",
    "I remember your talk was very clear.",
    "The clock says ten.",
    "Then we finish early.",
    "This one is cheap, but that one is expensive. Why?",
    "It is difficult, but it matters.",
    "I will pay in cash. Could I have a receipt?",
    "My parents asked about my educational background before I chose it.",
  ]) {
    assert.ok(!dialogueText.includes(stilted), `stilted line is back: ${stilted}`);
  }
  assert.ok(dialogueText.includes("I'll pay in cash. Could I have a receipt?"));
  assert.ok(dialogueText.includes("Say hello back for me. Before you go, could you spell your name?"));
});

test("EXP-08A.1 IPA and ARPAbet describe the same word", () => {
  // QA-02 H-4. The validator checks every entry; these are the four it confirmed by hand.
  validatePack();
  assert.equal(itemById.get("pronunciation-m05-001").arpabet, "W EH1 N Z D EY2", "Wednesday's IPA ends in /deɪ/");
  assert.equal(itemById.get("pronunciation-m05-002").ipa_en_us, "/ˈaʊ.ɚ/", "hour is two syllables, matching AW1 ER0");
  assert.equal(itemById.get("pronunciation-m05-003").ipa_en_us, "/ˈmɪn.ət/", "minute must match its AH0");
  assert.equal(itemById.get("pronunciation-m06-005").ipa_en_us, "/ˈsɝː.vəs/", "service must match its AH0");
  // The alternatives are recorded rather than silently discarded.
  assert.deepEqual(itemById.get("pronunciation-m05-003").ipa_variants, ["/ˈmɪn.ɪt/"]);
  for (const item of pronunciation) {
    assert.ok(item.ipa_convention.includes("General American"));
  }
});

test("EXP-08A.1 every pronunciation drill trains its own target", () => {
  // QA-02 H-5/H-6: drills used to practise unrelated words.
  for (const item of pronunciation) {
    const drills = [...item.minimal_pairs, ...item.contrast_drills, ...item.stress_drills];
    const trainsWord = drills.some((drill) => drill.toLowerCase().includes(item.word.toLowerCase()));
    const focusSymbols = [...item.sound_focus.matchAll(/\/([^/]+)\//g)].map((match) => match[1]);
    const trainsSound = focusSymbols.some((symbol) => item.ipa_en_us.includes(symbol));
    assert.ok(trainsWord || trainsSound, `${item.id} (${item.word}) trains neither its word nor a sound it contains`);
  }
  for (const [id, gone] of [
    ["pronunciation-m03-002", "record noun / record verb"],
    ["pronunciation-m04-005", "present noun / present verb"],
    ["pronunciation-m05-001", "weekday / weekend"],
    ["pronunciation-m04-003", "play / pay"],
    ["pronunciation-m08-003", "comfortable / comfort"],
  ]) {
    const item = itemById.get(id);
    const drills = [...item.minimal_pairs, ...item.contrast_drills, ...item.stress_drills];
    assert.ok(!drills.includes(gone), `${id} still drills "${gone}"`);
  }
  // work/woke differs by exactly one vowel phoneme, so it is a minimal pair, not a build-up.
  assert.equal(itemById.get("pronunciation-m03-003").drill_type, "minimal-pair");
});

test("EXP-08A.1 the manifest describes this stage honestly", () => {
  // QA-02 §18: the manifest still said EXP-06A.1 / 1.1.0 after two remediation stages.
  assert.equal(manifest.stage, "EXP-08A.1");
  assert.notEqual(manifest.version, "1.1.0");
  assert.notEqual(manifest.scope, "evidence-harmonization-content-schema-validation-only");
  assert.ok(manifest.stage_history.some((entry) => entry.stage === "EXP-08A"));
  for (const claim of ["native-reviewed", "live-tutor-approved", "production-ready"]) {
    assert.ok(manifest.not_claimed.includes(claim), `the manifest must keep disclaiming "${claim}"`);
  }
  // Counts are derived from the generated arrays, not typed in by hand.
  assert.equal(manifest.counts.vocabulary, vocabulary.length);
  assert.equal(manifest.counts.phrases, phrases.length);
  assert.equal(manifest.counts.dialogues, dialogues.length);
  assert.equal(manifest.counts.common_errors, commonErrors.length);
  assert.equal(manifest.counts.pronunciation, pronunciation.length);
  assert.equal(manifest.counts.idioms_proverbs, expressions.length);
  assert.equal(manifest.counts.core_total, 384);
  assert.ok(manifest.review_gate.outstanding_human_decisions.length >= 3);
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

const PACK_FILES = ["vocabulary.json", "phrases.json", "dialogues.json", "common-errors.json", "pronunciation.json", "idioms-proverbs.json", "manifest.json"];
const toLf = (text) => text.replace(/\r\n/g, "\n");

test("EXP-08A regeneration is deterministic and preserves the remediation", async () => {
  // The generator is the source of truth. If it could reproduce the old broken content over
  // these fixes, the JSON would silently drift back on the next harmonize run.
  //
  // EXP-08A.1: the comparison normalises line endings and the original bytes are restored
  // afterwards, so this test can neither fail because of how Git checked the files out nor leave
  // the working tree modified. Normalising newlines cannot mask a real content change: only \r\n
  // is collapsed, and every other byte still has to match exactly.
  const before = PACK_FILES.map((name) => [name, fs.readFileSync(path.join(packRoot, name))]);
  const { execFileSync } = await import("node:child_process");
  execFileSync(process.execPath, [path.join(repoRoot, "scripts", "harmonize-english-foundations-pack.mjs")], { stdio: "pipe" });
  try {
    for (const [name, original] of before) {
      const regenerated = fs.readFileSync(path.join(packRoot, name), "utf8");
      assert.equal(toLf(regenerated), toLf(original.toString("utf8")), `${name} changed on regeneration`);
    }
  } finally {
    // Leave the checkout exactly as it was found, byte for byte.
    for (const [name, original] of before) fs.writeFileSync(path.join(packRoot, name), original);
  }
});

test("EXP-08A.1 the first regeneration of a CRLF checkout is already deterministic", async () => {
  // INT-P02 found an inherited EXP-08A defect: on a fresh Windows checkout with
  // core.autocrlf=true the pack arrived as CRLF while the generator always writes LF, so the
  // FIRST `npm test` failed, rewrote the files, and only passed on the second run.
  //
  // This reproduces that exact starting state in a throwaway tree — CRLF pack, CRLF generator —
  // and proves the first run now agrees with the canonical content. .gitattributes additionally
  // makes real checkouts arrive as LF, so both halves of the fix are covered.
  const os = await import("node:os");
  const { execFileSync } = await import("node:child_process");
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "exp08a1-crlf-"));
  try {
    const scriptDirectory = path.join(workspace, "scripts");
    const packDirectory = path.join(workspace, "knowledge", "domain-packs", "english-foundations-v1");
    fs.mkdirSync(scriptDirectory, { recursive: true });
    fs.mkdirSync(packDirectory, { recursive: true });

    const toCrlf = (text) => toLf(text).replace(/\n/g, "\r\n");
    const generator = "harmonize-english-foundations-pack.mjs";
    fs.writeFileSync(
      path.join(scriptDirectory, generator),
      toCrlf(fs.readFileSync(path.join(repoRoot, "scripts", generator), "utf8")),
    );
    for (const name of PACK_FILES) {
      fs.writeFileSync(path.join(packDirectory, name), toCrlf(fs.readFileSync(path.join(packRoot, name), "utf8")));
    }

    execFileSync(process.execPath, [path.join(scriptDirectory, generator)], { stdio: "pipe" });

    for (const name of PACK_FILES) {
      const produced = fs.readFileSync(path.join(packDirectory, name), "utf8");
      assert.equal(
        toLf(produced),
        toLf(fs.readFileSync(path.join(packRoot, name), "utf8")),
        `${name} does not match the canonical pack on a first CRLF run`,
      );
      assert.ok(!produced.includes("\r\n"), `${name}: the generator's declared newline policy is LF`);
    }
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});
