import type { CommonErrorItem } from "../knowledge/contracts.ts";
import type {
  CoachGroundingContext,
  CoachGroundingItem,
  PedagogicalLessonPlan,
  SelectedLessonItem,
} from "../knowledge/pedagogy-contracts.ts";
import { createPedagogicalLessonPlan } from "../knowledge/pedagogy.ts";
import { createCoachGroundingContext } from "./grounding.ts";
import {
  GROUNDED_COACH_PROVIDER,
  type GroundedCoachCorrection,
  type GroundedCoachResponse,
  GroundedCoachValidationError,
  type KnowledgeGroundedCoachRequest,
} from "./grounded-contracts.ts";

export interface GroundedCoachExecution {
  plan: PedagogicalLessonPlan;
  grounding: CoachGroundingContext;
  response: GroundedCoachResponse;
}

export function executeKnowledgeGroundedCoach(request: KnowledgeGroundedCoachRequest): GroundedCoachExecution {
  const plan = createPedagogicalLessonPlan({
    module_id: request.module_id,
    target_cefr_level: request.cefr_level,
    session_seed: request.session_seed,
  });
  const grounding = createCoachGroundingContext(plan);
  const groundedCorrection = findCorrection(request.learner_transcript, plan.common_errors);
  const response = generateLocalResponse(request, grounding, groundedCorrection);
  validateGroundedResponse(request, grounding, plan, response);
  return { plan, grounding, response };
}

function generateLocalResponse(
  request: KnowledgeGroundedCoachRequest,
  grounding: CoachGroundingContext,
  correction: GroundedCoachCorrection | null,
): GroundedCoachResponse {
  const primary = choose(grounding.primary_targets, request.turn_number - 1);
  const supporting = request.turn_number > 1
    ? choose(grounding.supporting_review, request.turn_number - 2)
    : undefined;
  const targetIds = unique([
    grounding.primary_dialogue.id,
    ...(primary ? [primary.id] : []),
    ...(correction && grounding.primary_targets.some(({ id }) => id === correction.evidence_item_id)
      ? [correction.evidence_item_id]
      : []),
  ]);
  const supportIds = unique([
    ...(supporting ? [supporting.id] : []),
    ...(correction && grounding.supporting_review.some(({ id }) => id === correction.evidence_item_id)
      ? [correction.evidence_item_id]
      : []),
  ]);
  const itemById = new Map(
    [...grounding.primary_targets, ...grounding.supporting_review].map((item) => [item.id, item]),
  );
  const sourceIds = unique([
    ...grounding.primary_dialogue.source_ids,
    ...[...targetIds, ...supportIds].flatMap((id) => itemById.get(id)?.source_ids ?? []),
  ]).sort();
  const dialogueFocus = grounding.primary_dialogue.turns[0]?.display_text ?? "Practice the dialogue.";
  const focusInstruction = primary?.content_type === "common_errors"
    ? `راجع التصحيح المعتمد: ${primary.teaching_text}`
    : `تدرب على ${primary?.teaching_text ?? dialogueFocus}`;
  const reviewNote = supporting ? ` مراجعة مساندة: ${sentence(supporting.teaching_text)}` : "";
  const correctionNote = correction && correction.evidence_item_id !== primary?.id
    ? ` التصحيح: ${sentence(correction.corrected_text)}`
    : "";
  const completed = request.session_state === "complete";
  const followUp = completed ? null : chooseTeacherTurn(grounding, request.turn_number);

  return {
    coach_text: `الدور ${request.turn_number}: ${sentence(focusInstruction)}${reviewNote}${correctionNote}`,
    tts_text: `Practice turn ${request.turn_number}. ${sentence(spokenFocus(primary, dialogueFocus))}`,
    follow_up_question: followUp,
    correction,
    used_target_item_ids: targetIds,
    used_supporting_review_item_ids: supportIds,
    source_ids: sourceIds,
    turn_number: request.turn_number,
    session_state: completed ? "completed" : "active",
    grounding_id: grounding.grounding_id,
    provider: GROUNDED_COACH_PROVIDER,
    validation_warnings: [],
  };
}

function findCorrection(
  transcript: string,
  errors: Array<SelectedLessonItem<CommonErrorItem>>,
): GroundedCoachCorrection | null {
  const match = errors.find(({ item }) => transcript.includes(item.wrong));
  if (!match) return null;
  return {
    original_text: match.item.wrong,
    corrected_text: match.item.correct,
    explanation_ar: match.item.explanation_ar,
    evidence_item_id: match.item.id,
    meaning_preserved: true,
  };
}

export function validateGroundedResponse(
  request: KnowledgeGroundedCoachRequest,
  grounding: CoachGroundingContext,
  plan: PedagogicalLessonPlan,
  response: GroundedCoachResponse,
): void {
  const primaryIds = new Set([grounding.primary_dialogue.id, ...grounding.primary_targets.map(({ id }) => id)]);
  const supportIds = new Set(grounding.supporting_review.map(({ id }) => id));
  const excludedIds = new Set(grounding.excluded_review_item_ids);
  const knownSources = new Set(grounding.source_ids);
  assert(response.provider === GROUNDED_COACH_PROVIDER, "Invalid grounded provider.");
  assert(response.grounding_id === grounding.grounding_id, "Invalid grounding_id.");
  assert(response.turn_number === request.turn_number, "Invalid turn_number.");
  assert(response.used_target_item_ids.every((id) => primaryIds.has(id)), "Target ID is outside grounding.");
  assert(response.used_supporting_review_item_ids.every((id) => supportIds.has(id)), "Review ID is outside grounding.");
  assert(
    [...response.used_target_item_ids, ...response.used_supporting_review_item_ids].every((id) => !excludedIds.has(id)),
    "Excluded review item was used.",
  );
  assert(response.source_ids.every((id) => knownSources.has(id)), "Source ID is outside grounding.");
  assert(grounding.primary_dialogue.cefr_level === request.cefr_level, "Dialogue level is above learner level.");
  assert(grounding.primary_targets.every((item) => item.cefr_level === request.cefr_level), "Primary target level mismatch.");
  assert(grounding.supporting_review.every((item) => levelRank(item.cefr_level) < levelRank(request.cefr_level)), "Review level is not lower.");
  const usedItems = new Map<string, CoachGroundingItem>(
    [...grounding.primary_targets, ...grounding.supporting_review].map((item) => [item.id, item]),
  );
  const requiredSources = unique([
    ...grounding.primary_dialogue.source_ids,
    ...[...response.used_target_item_ids, ...response.used_supporting_review_item_ids]
      .flatMap((id) => usedItems.get(id)?.source_ids ?? []),
  ]).sort();
  assert(JSON.stringify(response.source_ids) === JSON.stringify(requiredSources), "Response sources do not match used items.");
  const matchingErrors = plan.common_errors.filter(({ item }) => request.learner_transcript.includes(item.wrong));
  if (!response.correction) {
    assert(matchingErrors.length === 0, "A grounded correction was omitted.");
  } else {
    const evidence = matchingErrors.find(({ item }) => item.id === response.correction?.evidence_item_id)?.item;
    assert(Boolean(evidence), "Correction evidence is not grounded in the learner transcript.");
    assert(request.learner_transcript.includes(response.correction.original_text), "Correction original text is not in transcript.");
    assert(response.correction.original_text === evidence?.wrong, "Correction original text differs from evidence.");
    assert(response.correction.corrected_text === evidence?.correct, "Correction changes the grounded correction.");
    assert(response.correction.explanation_ar === evidence?.explanation_ar, "Correction explanation is not grounded.");
    assert(response.correction.meaning_preserved === true, "Correction meaning-preservation flag is missing.");
  }
  if (request.session_state === "complete") {
    assert(response.session_state === "completed" && response.follow_up_question === null, "Completed session must not continue.");
  } else {
    const expectedFollowUps = groundedFollowUps(grounding);
    assert(response.session_state === "active", "Active session state changed unexpectedly.");
    assert(Boolean(response.follow_up_question) && expectedFollowUps.includes(response.follow_up_question ?? ""), "Follow-up is not grounded.");
  }
}


function groundedFollowUps(context: CoachGroundingContext): string[] {
  return context.primary_dialogue.turns
    .filter(({ speaker }) => speaker === "teacher")
    .map(({ display_text }) => `What do you say next after: "${display_text}"?`);
}
function choose<T>(items: T[], index: number): T | undefined {
  return items.length ? items[index % items.length] : undefined;
}

function chooseTeacherTurn(context: CoachGroundingContext, turnNumber: number): string {
  const chosen = choose(groundedFollowUps(context), turnNumber - 1);
  return chosen ?? "What do you say next?";
}

function spokenFocus(item: CoachGroundingItem | undefined, fallback: string): string {
  if (!item) return fallback;
  if (item.content_type !== "common_errors") return item.teaching_text;
  return item.teaching_text.split(" → ").at(-1) ?? item.teaching_text;
}

function sentence(value: string): string {
  const text = value.trim();
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function levelRank(level: "A1" | "A2" | "B1"): number {
  return { A1: 0, A2: 1, B1: 2 }[level];
}

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new GroundedCoachValidationError(message);
}
