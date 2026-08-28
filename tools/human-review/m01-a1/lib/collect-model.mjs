/**
 * HR-UI-01 — M01/A1 human-review model collector.
 *
 * Reads the legal content and deterministic runtime of THIS branch and returns the exact,
 * reviewer-facing model the offline console renders. Nothing here is authored by hand: every
 * English or Arabic string is copied verbatim from a KnowledgeItem field or produced by the
 * grounded runtime, and the collector throws if the branch drifts from the frozen M01/A1 slice.
 *
 * No network. No provider calls. No writes. Pure read + assemble.
 */
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "..", "..", "..", "..");

const MODULE_ID = "M01";
const LEVEL = "A1";
const SESSION_SEED = "M01-A1-default";

/** The exact commit this console is frozen against (HR-UI-01 brief §1). */
export const EXPECTED_SOURCE_SHA = "9325f1ff4a80bc3b134005967ee055c7db6b00ee";
export const SOURCE_BRANCH = "int/p03-grounded-dynamic-tts-bridge";
export const EXPECTED_PLAN_ID = "lesson-M01-A1-9f8a2508";
export const MODEL_SCHEMA_VERSION = "hr-ui01-review-model-v1";
export const CONSOLE_VERSION = "HR-UI-01.1";

/** Core closure expected by the brief (HR-UI-01 §5). Verified against the live plan below. */
export const EXPECTED_CLOSURE_IDS = [
  "dialogue-m01-001",
  "vocab-m01-004", "vocab-m01-005", "vocab-m01-007", "vocab-m01-010",
  "vocab-m01-011", "vocab-m01-012", "vocab-m01-013", "vocab-m01-016",
  "phrase-m01-001", "phrase-m01-003", "phrase-m01-004", "phrase-m01-005",
  "error-m01-001", "error-m01-003",
  "pronunciation-m01-001", "pronunciation-m01-002",
];

/** The six spoken tutor outputs the brief expects from the seeded six-turn session (HR-UI-01 §6). */
export const EXPECTED_SPOKEN_OUTPUTS = [
  "Hello. My name is Amal.",
  "Good morning. I live in Riyadh.",
  "I am from Jeddah.",
  "Nice to meet you.",
  "please.",
  "Nice to meet you, Faisal. Where are you from?",
];

export const DECISION_MAPPING = {
  "Looks good": "SIGNED_OFF",
  "Needs change": "NEEDS_EDIT",
  "Do not use": "BLOCKED",
};

async function importRuntime() {
  const load = (relative) => import(pathToFileURL(path.join(REPO_ROOT, relative)).href);
  const [pedagogy, grounding, coachRuntime, coachContracts, sessionRuntime, sessionContracts, knowledgeRuntime] =
    await Promise.all([
      load("lib/knowledge/pedagogy.ts"),
      load("lib/coach/grounding.ts"),
      load("lib/coach/grounded-runtime.ts"),
      load("lib/coach/grounded-contracts.ts"),
      load("lib/session/grounded-runtime.ts"),
      load("lib/session/grounded-contracts.ts"),
      load("lib/knowledge/runtime.ts"),
    ]);
  return { pedagogy, grounding, coachRuntime, coachContracts, sessionRuntime, sessionContracts, knowledgeRuntime };
}

function assert(condition, message) {
  if (!condition) throw new Error(`HR-UI-01 model collection failed: ${message}`);
}

/** Mirrors grounding.ts `sentence()` so surface framing matches the runtime exactly. */
function sentence(value) {
  const text = String(value).trim();
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function idNumber(id) {
  const match = id.match(/(\d+)$/);
  return match ? match[1] : id;
}

export async function collectReviewModel() {
  const rt = await importRuntime();
  const { createPedagogicalLessonPlan } = rt.pedagogy;
  const { createCoachGroundingContext } = rt.grounding;
  const { executeKnowledgeGroundedCoach } = rt.coachRuntime;
  const { KNOWLEDGE_GROUNDED_MODE, parseKnowledgeGroundedCoachRequest } = rt.coachContracts;
  const { executeGroundedSessionAction } = rt.sessionRuntime;
  const { parseGroundedSessionAction } = rt.sessionContracts;
  const { getItemById } = rt.knowledgeRuntime;

  const plan = createPedagogicalLessonPlan({
    module_id: MODULE_ID, target_cefr_level: LEVEL, session_seed: SESSION_SEED,
  });
  const grounding = createCoachGroundingContext(plan);

  // --- Closure verification (HR-UI-01 §5) ---
  const actualClosure = [...plan.primary_target_item_ids].sort();
  const expectedClosure = [...EXPECTED_CLOSURE_IDS].sort();
  assert(
    JSON.stringify(actualClosure) === JSON.stringify(expectedClosure),
    `closure drift. expected ${expectedClosure.join(",")} got ${actualClosure.join(",")}`,
  );
  assert(plan.supporting_review_item_ids.length === 0, "unexpected supporting_review items in the M01/A1 slice");
  assert(plan.plan_id === EXPECTED_PLAN_ID, `plan_id drift: ${plan.plan_id}`);
  assert(grounding.grounding_id === `grounding-${EXPECTED_PLAN_ID}`, `grounding_id drift: ${grounding.grounding_id}`);

  const groundingById = new Map(grounding.primary_targets.map((item) => [item.id, item]));

  // --- Seeded six-turn session (HR-UI-01 §6) ---
  let session = executeGroundedSessionAction(parseGroundedSessionAction({
    action: "start", module_id: MODULE_ID, cefr_level: LEVEL, session_seed: SESSION_SEED,
  }));
  const learnerPlaceholders = [];
  for (let turn = 1; turn <= 6; turn += 1) {
    session = executeGroundedSessionAction(parseGroundedSessionAction({
      action: "submit_turn",
      session,
      learner_transcript: `learner turn ${turn}`,
      expected_turn_number: turn,
    }));
    learnerPlaceholders.push(turn);
  }
  assert(session.status === "completed", `session did not complete: ${session.status}`);

  const spokenOutputs = session.turns.map((entry) => entry.coach_response.tts_text);
  assert(
    JSON.stringify(spokenOutputs) === JSON.stringify(EXPECTED_SPOKEN_OUTPUTS),
    `spoken output drift:\n  expected ${JSON.stringify(EXPECTED_SPOKEN_OUTPUTS)}\n  got      ${JSON.stringify(spokenOutputs)}`,
  );

  const dialogueItem = getItemById(plan.primary_dialogue.item.id);
  const teacherTurns = dialogueItem.turns.filter((turn) => turn.speaker === "teacher");
  assert(teacherTurns.length === 4, `expected 4 teacher turns, got ${teacherTurns.length}`);

  const TYPE_LABELS = {
    dialogue: "Dialogue",
    phrase: "Useful phrase",
    vocab: "Vocabulary example",
    error: "Correction",
    pronunciation: "Pronunciation",
  };

  const spokenSurfaces = session.turns.map((entry) => {
    const response = entry.coach_response;
    const specificId = response.used_target_item_ids.find((id) => id !== dialogueItem.id) ?? dialogueItem.id;
    const prefix = specificId.split("-")[0];
    return {
      key: `SURF-TTS-T${entry.turn_number}`,
      technical_key: `TTS-T${entry.turn_number}`,
      turn_number: entry.turn_number,
      text: response.tts_text,
      type_label: TYPE_LABELS[prefix] ?? "Dialogue",
      coach_text_ar: response.coach_text,
      follow_up_shown: response.follow_up_question,
      session_state: response.session_state,
      item_id: specificId,
      content_type: prefix === "vocab" ? "vocabulary" : prefix === "error" ? "common_errors" : prefix === "phrase" ? "phrases" : prefix,
      source_ids: [...response.source_ids],
    };
  });

  // --- Follow-up questions (HR-UI-01 §11) — mirrors grounded-runtime.ts groundedFollowUps() ---
  const followUps = teacherTurns.map((turn, index) => ({
    key: `SURF-FU-${index + 1}`,
    technical_key: `FU-${index + 1}`,
    text: `What do you say next after: "${turn.display_text}"?`,
    quoted_turn: turn.display_text,
    ends_with_double_question_mark: /\?$/.test(turn.display_text),
  }));
  assert(followUps.length === 4, `expected 4 follow-ups, got ${followUps.length}`);

  // --- Correction surfaces (HR-UI-01 §16) ---
  const correctionSurfaces = plan.common_errors.map((selected, index) => {
    const item = selected.item;
    const groundItem = groundingById.get(item.id);
    assert(groundItem, `no grounding item for ${item.id}`);
    // Confirm the runtime actually emits this correction for a transcript containing the wrong text.
    const request = parseKnowledgeGroundedCoachRequest({
      mode: KNOWLEDGE_GROUNDED_MODE,
      module_id: MODULE_ID, cefr_level: LEVEL, session_seed: SESSION_SEED,
      learner_transcript: item.wrong, conversation_history: [], turn_number: 2, session_state: "active",
    });
    const { response } = executeKnowledgeGroundedCoach(request);
    assert(response.correction && response.correction.evidence_item_id === item.id,
      `runtime did not emit the grounded correction for ${item.id}`);
    assert(response.correction.corrected_text === item.correct, `correction text drift for ${item.id}`);

    const reachedTurn = spokenSurfaces.find((surface) => surface.item_id === item.id)?.turn_number ?? null;
    return {
      key: `SURF-CORR-${index + 1}`,
      technical_key: `CORR-${index + 1}`,
      item_id: item.id,
      learner_says: item.wrong,
      tutor_corrects: item.correct,
      explanation_ar: item.explanation_ar,
      spoken_corrected_surface: sentence(groundItem.spoken_text),
      error_type: item.error_type,
      reached_tts_in_six_turn_session: reachedTurn !== null,
      reached_on_turn: reachedTurn,
      trigger_note: `Only appears when the learner's words literally contain: "${item.wrong}"`,
      source_ids: [...item.source_ids],
    };
  });
  assert(correctionSurfaces.length === 2, `expected 2 correction surfaces, got ${correctionSurfaces.length}`);

  // --- Pronunciation surfaces (HR-UI-01 §17) ---
  const pronunciationSurfaces = plan.pronunciation.map((selected, index) => {
    const item = selected.item;
    const groundItem = groundingById.get(item.id);
    assert(groundItem, `no grounding item for ${item.id}`);
    const reachedTurn = spokenSurfaces.find((surface) => surface.item_id === item.id)?.turn_number ?? null;
    return {
      key: `SURF-PRON-${index + 1}`,
      technical_key: `PRON-${index + 1}`,
      item_id: item.id,
      target_word: item.word,
      what_learner_hears: sentence(groundItem.spoken_text),
      ipa_en_us: item.ipa_en_us,
      arpabet: item.arpabet,
      drill_type: item.drill_type ?? null,
      minimal_pairs: [...(item.minimal_pairs ?? [])],
      reached_tts_in_six_turn_session: reachedTurn !== null,
      reached_on_turn: reachedTurn,
      source_ids: [...item.source_ids],
    };
  });
  assert(pronunciationSurfaces.length === 2, `expected 2 pronunciation surfaces, got ${pronunciationSurfaces.length}`);

  // --- Content cards (HR-UI-01 §12-17) ---
  const dialogueCard = {
    key: "KI-DIALOGUE-M01-001",
    technical_key: dialogueItem.id,
    item_id: dialogueItem.id,
    situation_ar: dialogueItem.situation,
    learning_outcomes_ar: [...dialogueItem.learning_outcomes],
    turns: dialogueItem.turns.map((turn, index) => ({
      index,
      speaker: turn.speaker,
      english: turn.display_text,
      arabic: turn.meaning_ar,
    })),
    source_ids: [...dialogueItem.source_ids],
    evidence_status: dialogueItem.evidence_status,
    live_tutor_review_status: dialogueItem.live_tutor_review_status,
  };

  const wordCards = plan.lesson_words.map((selected) => {
    const item = selected.item;
    return {
      key: `KI-VOCAB-M01-${idNumber(item.id)}`,
      technical_key: item.id,
      item_id: item.id,
      word: item.word,
      meaning_ar: item.meaning_ar,
      example_en: item.example_en,
      example_ar: item.example_ar ?? null,
      part_of_speech: item.part_of_speech ?? null,
      source_ids: [...item.source_ids],
      evidence_status: item.evidence_status,
      live_tutor_review_status: item.live_tutor_review_status,
    };
  });
  assert(wordCards.length === 8, `expected 8 word cards, got ${wordCards.length}`);

  const phraseCards = plan.phrases.map((selected) => {
    const item = selected.item;
    return {
      key: `KI-PHRASE-M01-${idNumber(item.id)}`,
      technical_key: item.id,
      item_id: item.id,
      phrase: item.display_text,
      what_learner_may_hear: item.tts_text,
      meaning_ar: item.meaning_ar,
      situation_ar: item.situation ?? null,
      formality: item.formality ?? null,
      source_ids: [...item.source_ids],
      evidence_status: item.evidence_status,
      live_tutor_review_status: item.live_tutor_review_status,
    };
  });
  assert(phraseCards.length === 4, `expected 4 phrase cards, got ${phraseCards.length}`);

  const correctionCards = plan.common_errors.map((selected) => {
    const item = selected.item;
    const groundItem = groundingById.get(item.id);
    return {
      key: `KI-ERROR-M01-${idNumber(item.id)}`,
      technical_key: item.id,
      item_id: item.id,
      learner_says: item.wrong,
      tutor_corrects: item.correct,
      explanation_ar: item.explanation_ar,
      corrective_feedback_ar: item.corrective_feedback ?? null,
      spoken_correction: sentence(groundItem.spoken_text),
      error_type: item.error_type,
      source_ids: [...item.source_ids],
      evidence_status: item.evidence_status,
      live_tutor_review_status: item.live_tutor_review_status,
    };
  });

  const pronunciationCards = plan.pronunciation.map((selected) => {
    const item = selected.item;
    const groundItem = groundingById.get(item.id);
    return {
      key: `KI-PRON-M01-${idNumber(item.id)}`,
      technical_key: item.id,
      item_id: item.id,
      target_word: item.word,
      what_learner_hears: sentence(groundItem.spoken_text),
      ipa_en_us: item.ipa_en_us,
      arpabet: item.arpabet,
      sound_focus: item.sound_focus ?? null,
      drill_type: item.drill_type ?? null,
      minimal_pairs: [...(item.minimal_pairs ?? [])],
      saudi_learner_challenge_ar: item.saudi_learner_challenge ?? null,
      coaching_tip_ar: item.coaching_tip_ar ?? null,
      source_ids: [...item.source_ids],
      evidence_status: item.evidence_status,
      live_tutor_review_status: item.live_tutor_review_status,
    };
  });

  // --- Special attention (HR-UI-01 §18) ---
  const jeddahTurn = dialogueItem.turns.find((turn) => turn.display_text.startsWith("I'm from Jeddah"));
  const welcomeTurn = dialogueItem.turns.find((turn) => turn.display_text.startsWith("Welcome to Riyadh"));
  assert(jeddahTurn && welcomeTurn, "dialogue exchange for Q1 is no longer present");

  const afternoon = wordCards.find((card) => card.word === "afternoon");
  const evening = wordCards.find((card) => card.word === "evening");
  assert(afternoon && evening, "afternoon/evening vocabulary for Q2 is no longer present");

  const bareWordSurface = pronunciationSurfaces.find((surface) => surface.target_word === "please");
  assert(bareWordSurface, "the bare 'please.' surface for Q3 is no longer present");

  const doubleQuestionFollowUp = followUps.find((followUp) => followUp.ends_with_double_question_mark);
  assert(doubleQuestionFollowUp, "the double-question-mark follow-up for Q4 is no longer present");

  const countryWord = wordCards.find((card) => card.word === "country");
  const spellWord = wordCards.find((card) => card.word === "spell");
  const lastSpoken = spokenSurfaces[spokenSurfaces.length - 1];
  const q5Items = [];
  if (countryWord && /\?$/.test(countryWord.example_en)) {
    q5Items.push({
      id: "Q5a-COUNTRY-QUESTION",
      prompt: `Vocabulary example for "country": "${countryWord.example_en}"`,
      ask: "Does this sound natural in American English for a beginner?",
    });
  }
  if (spellWord && /please\?$/.test(spellWord.example_en)) {
    q5Items.push({
      id: "Q5b-SPELL-REQUEST",
      prompt: `Vocabulary example for "spell": "${spellWord.example_en}"`,
      ask: "Does this sound natural in American English for a beginner?",
    });
  }
  if (lastSpoken && /\?$/.test(lastSpoken.text)) {
    q5Items.push({
      id: "Q5c-ENDS-ON-QUESTION",
      prompt: `The seeded six-turn session ends on turn ${lastSpoken.turn_number}: "${lastSpoken.text}"`,
      ask: "Ending the six-turn session on this question — does that land naturally?",
    });
  }

  const specialAttention = [
    {
      key: "Q1-DIALOGUE-LOGIC",
      answer_kind: "pass_or_rewrite",
      title: "Dialogue logic — the Jeddah / Riyadh exchange",
      lines: [
        { speaker: "Tutor", text: jeddahTurn.display_text, arabic: jeddahTurn.meaning_ar },
        { speaker: "Learner", text: welcomeTurn.display_text, arabic: welcomeTurn.meaning_ar },
      ],
      question: "Does this exchange make sense naturally?",
      options: ["Pass — natural", "Needs rewrite"],
      needs_rewrite_value: "Needs rewrite",
    },
    {
      key: "Q2-AFTERNOON-EVENING-AR",
      answer_kind: "arabic_examples",
      title: "Afternoon / evening — the Arabic examples",
      arabic_review: true,
      entries: [
        { label: "afternoon", meaning_ar: afternoon.meaning_ar, example_en: afternoon.example_en, example_ar: afternoon.example_ar },
        { label: "evening", meaning_ar: evening.meaning_ar, example_en: evening.example_en, example_ar: evening.example_ar },
      ],
      question: "Is each Arabic example an accurate, natural rendering of its English?",
      options: ["Accurate", "Needs change", "Not qualified to judge Arabic"],
    },
    {
      key: "Q3-PRONUNCIATION-FRAMING",
      answer_kind: "framing",
      title: "Pronunciation framing — a bare word",
      body: `What the learner hears for the "please" drill is just: "${bareWordSurface.what_learner_hears}"`,
      question: "Is a bare word enough here, or should the tutor frame the exercise?",
      options: ["A bare word is fine", "The tutor should frame it"],
      needs_rewrite_value: "The tutor should frame it",
    },
    {
      key: "Q4-FOLLOWUP-DOUBLE-QUESTION-MARK",
      answer_kind: "naturalness",
      title: "Follow-up wording",
      body: `Shown to the learner exactly as: ${doubleQuestionFollowUp.text}`,
      note: 'This is shown to the reviewer as-is, including the "?" before the closing quote. It is not auto-corrected.',
      question: "Does this sound natural for an A1 learner?",
      options: ["Sounds natural", "Needs rewrite"],
      needs_rewrite_value: "Needs rewrite",
    },
  ];
  if (q5Items.length > 0) {
    specialAttention.push({
      key: "Q5-OTHER-NATURALNESS",
      answer_kind: "multi_naturalness",
      title: "Other wording flagged for a naturalness check",
      note: "These are not assumed to be mistakes. Please give your own judgement on each.",
      items: q5Items.map((item) => ({ ...item, options: ["Sounds natural", "Needs a look"] })),
    });
  }

  // --- Review-unit registry (HR-UI-01 §20, §22, §24) ---
  const knowledgeItemUnits = [
    dialogueCard, ...wordCards, ...phraseCards, ...correctionCards, ...pronunciationCards,
  ].map((card) => ({ key: card.key, technical_key: card.technical_key, kind: "knowledge_item" }));
  const generatedSurfaceUnits = [
    ...spokenSurfaces, ...followUps, ...correctionSurfaces, ...pronunciationSurfaces,
  ].map((surface) => ({ key: surface.key, technical_key: surface.technical_key, kind: "generated_surface" }));

  assert(knowledgeItemUnits.length === 17, `expected 17 knowledge-item units, got ${knowledgeItemUnits.length}`);
  assert(generatedSurfaceUnits.length === 14, `expected 14 generated-surface units, got ${generatedSurfaceUnits.length}`);
  const allKeys = [...knowledgeItemUnits, ...generatedSurfaceUnits].map((unit) => unit.key);
  assert(new Set(allKeys).size === allKeys.length, "duplicate review-unit keys");

  // Reference metadata only. URLs are intentionally dropped: the console is offline and never
  // renders or links them, and keeping them out avoids any http(s) literal in the shipped file.
  const sources = grounding.sources.map((source) => ({
    id: source.id, publisher: source.publisher, title: source.title,
  }));

  return {
    schema_version: MODEL_SCHEMA_VERSION,
    console_version: CONSOLE_VERSION,
    generated_by: "tools/human-review/m01-a1/generate-console.mjs",
    source_branch: SOURCE_BRANCH,
    source_sha: EXPECTED_SOURCE_SHA,
    module: { id: plan.module.id, slug: plan.module.slug, title_ar: plan.module.title_ar },
    level: LEVEL,
    session_seed: SESSION_SEED,
    plan_id: plan.plan_id,
    grounding_id: grounding.grounding_id,
    decision_mapping: DECISION_MAPPING,
    closure: {
      expected_count: EXPECTED_CLOSURE_IDS.length,
      actual_count: plan.primary_target_item_ids.length,
      drift_from_brief: "none",
      ids: [...plan.primary_target_item_ids],
      counts: plan.selection_counts.primary,
      supporting_review_ids: [...plan.supporting_review_item_ids],
    },
    sources,
    learning_outcomes_ar: [...plan.learning_outcomes],
    experience: {
      session_completion_reason: session.completion_reason,
      learner_line_is_unknown: true,
      spoken_outputs: spokenSurfaces,
      follow_ups: followUps,
      correction_surfaces: correctionSurfaces,
      pronunciation_surfaces: pronunciationSurfaces,
    },
    content: {
      dialogue: dialogueCard,
      words: wordCards,
      phrases: phraseCards,
      corrections: correctionCards,
      pronunciation: pronunciationCards,
    },
    special_attention: specialAttention,
    review_units: {
      knowledge_items: knowledgeItemUnits,
      generated_surfaces: generatedSurfaceUnits,
      total: knowledgeItemUnits.length + generatedSurfaceUnits.length,
    },
    runtime_checks: {
      plan_id_matches: plan.plan_id === EXPECTED_PLAN_ID,
      closure_matches_brief: true,
      six_spoken_outputs: spokenOutputs,
      spoken_outputs_match_brief: true,
      teacher_turn_count: teacherTurns.length,
      generated_surface_count: generatedSurfaceUnits.length,
      knowledge_item_count: knowledgeItemUnits.length,
    },
  };
}

// Allow `node lib/collect-model.mjs` for a quick dump during development.
const invokedFile = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (invokedFile === import.meta.url) {
  collectReviewModel()
    .then((model) => process.stdout.write(`${JSON.stringify(model, null, 2)}\n`))
    .catch((error) => {
      process.stderr.write(`${error.stack ?? error}\n`);
      process.exitCode = 1;
    });
}
