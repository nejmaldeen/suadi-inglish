import {
  KNOWLEDGE_GROUNDED_MODE,
  parseKnowledgeGroundedCoachRequest,
  type GroundedCoachCorrection,
  type GroundedConversationTurn,
} from "../coach/grounded-contracts.ts";
import { createCoachGroundingContext, describeGroundingItemAr } from "../coach/grounding.ts";
import { executeKnowledgeGroundedCoach } from "../coach/grounded-runtime.ts";
import type { PedagogicalLessonPlan } from "../knowledge/pedagogy-contracts.ts";
import { createPedagogicalLessonPlan } from "../knowledge/pedagogy.ts";
import {
  MAX_GROUNDED_SESSION_TURNS,
  MAX_SESSION_SUMMARY_CORRECTIONS,
  MAX_SESSION_SUMMARY_STRENGTHS,
  MAX_SESSION_SUMMARY_VOCABULARY,
  type GroundedLearningSession,
  type GroundedSessionAction,
  type GroundedSessionCompletionReason,
  type GroundedSessionSummary,
  GroundedSessionValidationError,
  type GroundedSessionTurn,
  type GroundedSummaryVocabularyItem,
} from "./grounded-contracts.ts";

export function executeGroundedSessionAction(action: GroundedSessionAction): GroundedLearningSession {
  if (action.action === "start") {
    return createReadySession(action.module_id, action.cefr_level, action.session_seed);
  }
  const session = reconcileSessionSnapshot(action.session);
  if (action.action === "submit_turn") {
    if (action.expected_turn_number !== session.turn_number + 1) {
      invalidTransition("Turns cannot be skipped or repeated.");
    }
    return submitTurn(session, action.learner_transcript);
  }
  if (action.action === "complete") return completeSession(session, action.reason);
  return enterReview(session);
}

export function createReadySession(
  moduleId: GroundedLearningSession["module_id"],
  cefrLevel: GroundedLearningSession["cefr_level"],
  sessionSeed: string,
): GroundedLearningSession {
  const plan = createPedagogicalLessonPlan({
    module_id: moduleId,
    target_cefr_level: cefrLevel,
    session_seed: sessionSeed,
  });
  const grounding = createCoachGroundingContext(plan);
  return {
    session_id: `session-${plan.plan_id}`,
    module_id: moduleId,
    cefr_level: cefrLevel,
    session_seed: sessionSeed,
    plan_id: plan.plan_id,
    grounding_id: grounding.grounding_id,
    status: "ready",
    turn_number: 0,
    logical_started_at: 0,
    logical_completed_at: null,
    turns: [],
    corrections: [],
    used_target_item_ids: [],
    used_supporting_review_item_ids: [],
    source_ids: [],
    completion_reason: null,
    final_summary: null,
  };
}

export function reconcileSessionSnapshot(snapshot: GroundedLearningSession): GroundedLearningSession {
  let rebuilt = createReadySession(snapshot.module_id, snapshot.cefr_level, snapshot.session_seed);
  for (const turn of snapshot.turns) rebuilt = submitTurn(rebuilt, turn.learner_transcript);
  if (snapshot.completion_reason === "learner_finished") rebuilt = completeSession(rebuilt, "learner_finished");
  if (snapshot.status === "review") rebuilt = enterReview(rebuilt);
  if (canonicalJson(rebuilt) !== canonicalJson(snapshot)) {
    throw new GroundedSessionValidationError(
      "Session snapshot does not match server-reconciled state.",
      "invalid_session_snapshot",
    );
  }
  return rebuilt;
}

function submitTurn(session: GroundedLearningSession, learnerTranscript: string): GroundedLearningSession {
  if (session.status !== "ready" && session.status !== "active") {
    invalidTransition("A turn cannot be submitted after session completion.");
  }
  const nextTurn = session.turn_number + 1;
  if (nextTurn > MAX_GROUNDED_SESSION_TURNS) invalidTransition("The session turn limit has been reached.");
  const completesAtLimit = nextTurn === MAX_GROUNDED_SESSION_TURNS;
  const coachRequest = parseKnowledgeGroundedCoachRequest({
    mode: KNOWLEDGE_GROUNDED_MODE,
    module_id: session.module_id,
    cefr_level: session.cefr_level,
    session_seed: session.session_seed,
    learner_transcript: learnerTranscript,
    conversation_history: boundedHistory(session.turns),
    turn_number: nextTurn,
    session_state: completesAtLimit ? "complete" : "active",
  });
  const { response } = executeKnowledgeGroundedCoach(coachRequest);
  const turns: GroundedSessionTurn[] = [...session.turns, {
    turn_number: nextTurn,
    logical_at: nextTurn,
    learner_transcript: coachRequest.learner_transcript,
    coach_response: response,
  }];
  const advanced = aggregateSession({
    ...session,
    status: "active",
    turn_number: nextTurn,
    turns,
  });
  return completesAtLimit ? finalizeSession(advanced, "max_turns_reached") : advanced;
}

function completeSession(
  session: GroundedLearningSession,
  reason: "learner_finished",
): GroundedLearningSession {
  if (session.status !== "active" || session.turns.length === 0) {
    invalidTransition("Only an active session with at least one turn can be completed.");
  }
  return finalizeSession(session, reason);
}

function finalizeSession(
  session: GroundedLearningSession,
  reason: GroundedSessionCompletionReason,
): GroundedLearningSession {
  const completed: GroundedLearningSession = {
    ...session,
    status: "completed",
    logical_completed_at: session.turn_number,
    completion_reason: reason,
    final_summary: null,
  };
  const plan = buildPlan(completed);
  return { ...completed, final_summary: createGroundedSessionSummary(completed, plan, reason) };
}

function enterReview(session: GroundedLearningSession): GroundedLearningSession {
  if (session.status !== "completed" || !session.final_summary) {
    invalidTransition("Review is available only after session completion.");
  }
  return { ...session, status: "review" };
}

function aggregateSession(session: GroundedLearningSession): GroundedLearningSession {
  return {
    ...session,
    corrections: uniqueCorrections(session.turns.flatMap(({ coach_response }) =>
      coach_response.correction ? [coach_response.correction] : [])),
    used_target_item_ids: uniqueSorted(session.turns.flatMap(({ coach_response }) => coach_response.used_target_item_ids)),
    used_supporting_review_item_ids: uniqueSorted(
      session.turns.flatMap(({ coach_response }) => coach_response.used_supporting_review_item_ids),
    ),
    source_ids: uniqueSorted(session.turns.flatMap(({ coach_response }) => coach_response.source_ids)),
  };
}

export function createGroundedSessionSummary(
  session: GroundedLearningSession,
  plan: PedagogicalLessonPlan = buildPlan(session),
  reason: GroundedSessionCompletionReason = session.completion_reason ?? "learner_finished",
): GroundedSessionSummary {
  const primaryPlanIds = new Set(plan.primary_target_item_ids);
  const practicedPrimaryIds = session.used_target_item_ids.filter((id) => primaryPlanIds.has(id));
  const practicedIds = uniqueSorted([
    ...practicedPrimaryIds,
    ...session.used_supporting_review_item_ids,
  ]);
  const vocabulary = plan.lesson_words
    .filter(({ role, item }) => role === "primary_target" && practicedPrimaryIds.includes(item.id))
    .slice(0, MAX_SESSION_SUMMARY_VOCABULARY)
    .map(({ item }): GroundedSummaryVocabularyItem => ({
      item_id: item.id,
      word: item.word,
      meaning_ar: item.meaning_ar,
      example_en: item.example_en,
      source_ids: [...item.source_ids],
    }));
  const corrections = session.corrections.slice(0, MAX_SESSION_SUMMARY_CORRECTIONS);
  const totalTargets = plan.primary_target_item_ids.length;
  const completionPercent = totalTargets === 0 ? 0 : Math.round((practicedPrimaryIds.length / totalTargets) * 100);
  const overallScore = clamp(Math.round(35 + completionPercent * 0.5 + session.turns.length * 5 - corrections.length * 5));
  const correctionCountAr = corrections.length === 0 ? "دون تصحيحات فعلية"
    : corrections.length === 1 ? "مع تصحيح فعلي واحد"
    : `مع ${corrections.length} تصحيحات فعلية`;
  /**
   * EXP-09 (Saudi Tutor Style Pack v1, §E) — the review card addresses the learner directly, and
   * the previous second-person past forms (`أكملت`, `تدرّبت`, `استفدت`) are only gender-neutral
   * because Arabic is written undiacritised — the moment any of this is spoken it commits to a
   * gender the product never asked for. First-person-plural forms are gender-free in writing and
   * in speech. `قانونية` also read as "legal" rather than "evidence-backed"; `معتمدة` is the
   * word this pack already uses for a checked correction.
   */
  const strengths = [
    `أكملنا ${session.turns.length} أدوار نصية مرتكزة على خطة الدرس.`,
    `تدرّبنا على ${practicedPrimaryIds.length} من الأهداف الأساسية المستخدمة في الجلسة.`,
    corrections.length === 0
      ? "ما ظهرت في الأدوار أخطاء تطابق أدلة التصحيح المعتمدة المتاحة."
      : corrections.length === 1 ? "استفدنا من تصحيح معتمد واحد مرتبط بما قلناه." : `استفدنا من ${corrections.length} تصحيحات معتمدة مرتبطة بما قلناه.`,
  ].slice(0, MAX_SESSION_SUMMARY_STRENGTHS);
  const grounding = createCoachGroundingContext(plan);
  const nextItem = grounding.primary_targets.find(({ id }) => !practicedPrimaryIds.includes(id));
  const summary: GroundedSessionSummary = {
    schema_version: "grounded-session-summary-v1",
    overall_score: overallScore,
    score_basis: "textual-learning-evidence-only",
    pronunciation_score: null,
    score_note_ar: "هذه درجة تعليمية مبنية على التفاعل النصي وتغطية أهداف الدرس، وليست Pronunciation Score.",
    summary_ar: `خلّصنا جلسة نصية من ${session.turns.length} أدوار، وتدرّبنا على ${practicedPrimaryIds.length} أهداف أساسية ${correctionCountAr}.`,
    strengths,
    corrections,
    vocabulary,
    next_focus: nextItem
      ? { item_ids: [nextItem.id], guidance_ar: `خلنا نركز المرة الجاية على ${describeGroundingItemAr(nextItem)}.` }
      : { item_ids: [], guidance_ar: "خلنا نراجع الأهداف الأساسية اللي استخدمناها ونثبّت الإجابات الصحيحة." },
    practiced_item_ids: practicedIds,
    practiced_primary_target_item_ids: practicedPrimaryIds,
    supporting_review_item_ids: [...session.used_supporting_review_item_ids],
    source_ids: [...session.source_ids],
    lesson_goal_completion: {
      completed_primary_targets: practicedPrimaryIds.length,
      total_primary_targets: totalTargets,
      percent: completionPercent,
    },
    turn_count: session.turns.length,
    completion_reason: reason,
  };
  validateSummary(summary, session, plan);
  return summary;
}

function validateSummary(
  summary: GroundedSessionSummary,
  session: GroundedLearningSession,
  plan: PedagogicalLessonPlan,
): void {
  const planPrimary = new Set(plan.primary_target_item_ids);
  const planReview = new Set(plan.supporting_review_item_ids);
  const excluded = new Set(plan.excluded_review_item_ids);
  const primaryWords = new Set(plan.lesson_words.filter(({ role }) => role === "primary_target").map(({ item }) => item.id));
  assert(Number.isInteger(summary.overall_score) && summary.overall_score >= 0 && summary.overall_score <= 100, "Invalid score.");
  assert(summary.pronunciation_score === null && summary.score_basis === "textual-learning-evidence-only", "Pronunciation was inferred.");
  assert(summary.corrections.length <= MAX_SESSION_SUMMARY_CORRECTIONS, "Too many corrections.");
  assert(summary.vocabulary.length <= MAX_SESSION_SUMMARY_VOCABULARY, "Too many vocabulary items.");
  assert(summary.corrections.every((correction) => session.corrections.some((actual) =>
    canonicalJson(actual) === canonicalJson(correction))), "Summary invented a correction.");
  assert(summary.vocabulary.every(({ item_id }) => primaryWords.has(item_id) &&
    summary.practiced_primary_target_item_ids.includes(item_id)), "Summary invented vocabulary.");
  assert(summary.practiced_primary_target_item_ids.every((id) => planPrimary.has(id) && !planReview.has(id)), "Review counted as a primary target.");
  assert(summary.supporting_review_item_ids.every((id) => planReview.has(id)), "Invalid review item.");
  assert([...summary.practiced_item_ids, ...summary.next_focus.item_ids].every((id) => !excluded.has(id)), "Excluded item appeared.");
  assert(summary.source_ids.every((id) => plan.source_ids.includes(id)), "Summary source is outside the plan.");
}

function boundedHistory(turns: GroundedSessionTurn[]): GroundedConversationTurn[] {
  return turns.slice(-3).flatMap((turn) => [
    { role: "learner" as const, text: turn.learner_transcript },
    { role: "coach" as const, text: turn.coach_response.coach_text },
  ]);
}

function buildPlan(session: GroundedLearningSession): PedagogicalLessonPlan {
  const plan = createPedagogicalLessonPlan({
    module_id: session.module_id,
    target_cefr_level: session.cefr_level,
    session_seed: session.session_seed,
  });
  if (plan.plan_id !== session.plan_id || createCoachGroundingContext(plan).grounding_id !== session.grounding_id) {
    throw new GroundedSessionValidationError("Session plan identifiers are invalid.", "invalid_session_snapshot");
  }
  return plan;
}

function uniqueCorrections(values: GroundedCoachCorrection[]): GroundedCoachCorrection[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = `${value.evidence_item_id}|${value.original_text}|${value.corrected_text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function invalidTransition(message: string): never {
  throw new GroundedSessionValidationError(message, "invalid_transition");
}

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new GroundedSessionValidationError(message, "invalid_summary");
}
