import type { CommonErrorItem, DialogueTurn } from "../knowledge/contracts.ts";
import type {
  CoachGroundingContext,
  CoachGroundingItem,
  LessonContentType,
  PedagogicalLessonPlan,
  SelectedLessonItem,
} from "../knowledge/pedagogy-contracts.ts";
import { createPedagogicalLessonPlan } from "../knowledge/pedagogy.ts";
import { createCoachGroundingContext, describeGroundingItemAr } from "./grounding.ts";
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

/**
 * EXP-08A.2 (QA-03 H-3) — a fixed rotation of content types, one reserved slot per 6-turn cycle.
 * `dialogues` sits first so the primary dialogue is never starved out by vocabulary; `phrases`
 * sits second so an exact-level phrase is spoken at least once per cycle whenever one exists.
 * When the reserved type for a turn has no primary-target items in this context (e.g. M08/B1 has
 * zero exact-level phrases), the same turn falls through to the next type in the list instead of
 * silently landing on an empty selection — so the rotation degrades gracefully in sparse contexts
 * without ever inventing content or promoting a supporting_review item to primary.
 */
const FOCUS_ROTATION: LessonContentType[] = ["dialogues", "phrases", "vocabulary", "common_errors", "pronunciation", "expressions"];

function generateLocalResponse(
  request: KnowledgeGroundedCoachRequest,
  grounding: CoachGroundingContext,
  correction: GroundedCoachCorrection | null,
): GroundedCoachResponse {
  const { primary, dialogueTurn } = resolveTurnFocus(grounding, request.turn_number);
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
  const dialogueLabel = dialogueTurn?.display_text ?? grounding.primary_dialogue.turns[0]?.display_text ?? "الحوار الأساسي";
  /**
   * EXP-09 (Saudi Tutor Style Pack v1) — the Arabic tutor frame. The previous frames
   * (`تدرب على …`, `راجع التصحيح المعتمد: …`) were masculine-singular imperatives, so the tutor
   * silently assumed a male learner on every turn, and `التصحيح المعتمد` framed a teaching
   * moment as an administrative verdict. First-person-plural frames (`خلنا ن…`) route around
   * learner gender without ever inferring it, and read as a tutor working with the learner.
   */
  const focusInstruction = primary?.content_type === "common_errors"
    ? `خلنا ننتبه لنقطة بسيطة: ${primary.teaching_text} ${primary.meaning_or_guidance_ar}`
    : primary
      ? `خلنا نتدرب على ${describeGroundingItemAr(primary)}`
      : `خلنا نتدرب على الحوار: ${dialogueLabel}`;
  const reviewNote = supporting ? ` ومراجعة سريعة: ${sentence(describeGroundingItemAr(supporting))}` : "";
  const correctionNote = correction && correction.evidence_item_id !== primary?.id
    ? ` والصياغة الصح هنا: ${sentence(correction.corrected_text)}`
    : "";
  const completed = request.session_state === "complete";
  const followUp = completed ? null : chooseFollowUp(primary, dialogueTurn, grounding);
  const spoken = primary
    ? primary.spoken_text
    : (dialogueTurn?.tts_text ?? grounding.primary_dialogue.turns[0]?.tts_text ?? "Let's continue.");

  return {
    coach_text: `الدور ${request.turn_number}: ${sentence(focusInstruction)}${reviewNote}${correctionNote}`,
    tts_text: sentence(spoken),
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
    const { primary, dialogueTurn } = resolveTurnFocus(grounding, request.turn_number);
    assert(response.session_state === "active", "Active session state changed unexpectedly.");
    assert(
      Boolean(response.follow_up_question)
        && response.follow_up_question === chooseFollowUp(primary, dialogueTurn, grounding),
      "Follow-up is not aligned to this turn's spoken surface.",
    );
    if (primary && primary.content_type !== "pronunciation") {
      assert(
        (response.follow_up_question ?? "").includes(response.tts_text),
        "Follow-up must quote the sentence this turn spoke.",
      );
    }
  }
}


function choose<T>(items: T[], index: number): T | undefined {
  return items.length ? items[index % items.length] : undefined;
}

/**
 * The single focus decision for a turn: either a rotating primary-target item (`primary`), or a
 * teacher turn of the primary dialogue (`dialogueTurn`) when the rotation lands on `dialogues`.
 * `tts_text` and `follow_up_question` are both derived from this one result, so they can never
 * again rotate independently of each other.
 */
function resolveTurnFocus(
  context: CoachGroundingContext,
  turnNumber: number,
): { focusType: LessonContentType; primary: CoachGroundingItem | undefined; dialogueTurn: DialogueTurn | undefined } {
  const focusType = resolveFocusType(context, turnNumber);
  return {
    focusType,
    primary: focusType === "dialogues" ? undefined : pickFocusItem(context, focusType, turnNumber),
    dialogueTurn: focusType === "dialogues" ? chooseDialogueTeacherTurn(context, turnNumber) : undefined,
  };
}

/**
 * EXP-09A — the follow-up must rehearse the SAME surface this turn just spoke.
 *
 * It used to come from a `chooseTeacherTurn()` helper that indexed the primary dialogue's teacher
 * turns by turn number — a selector that shared nothing with `tts_text`. On every turn whose focus
 * type is not `dialogues` (turns 2–5 of a 6-turn cycle) `tts_text` is the focus item's
 * `spoken_text`, so the learner heard one sentence and was then asked about an unrelated dialogue
 * line. Deriving the follow-up from the same `{ primary, dialogueTurn }` decision that produces the
 * spoken surface keeps the two in lockstep for every module and level, with no rotation to drift.
 *
 * A pronunciation turn models a single word in isolation (`please.`), not a dialogue reply, so its
 * follow-up is an explicit say-it-again drill on that word, never a "what do you say next?".
 *
 * EXP-09 note kept: the dialogue prompt is a cue plus a short question (`You hear: "X" What do you
 * say next?`) rather than the old `What do you say next after: "X."?`, whose `."?` was not standard
 * U.S. punctuation and read as textbook instruction. The quoted line stays byte-identical to an
 * actual teacher turn.
 */
function chooseFollowUp(
  primary: CoachGroundingItem | undefined,
  dialogueTurn: DialogueTurn | undefined,
  context: CoachGroundingContext,
): string {
  if (primary) {
    if (primary.content_type === "pronunciation") {
      return `Now say "${primary.spoken_text}" again, clearly.`;
    }
    return `You hear: "${sentence(primary.spoken_text)}" Now say it back.`;
  }
  const teacherLine =
    dialogueTurn?.display_text
    ?? context.primary_dialogue.turns.find(({ speaker }) => speaker === "teacher")?.display_text;
  return teacherLine ? `You hear: "${teacherLine}" What do you say next?` : "What do you say next?";
}

function resolveFocusType(context: CoachGroundingContext, turnNumber: number): LessonContentType {
  const hasContent = (type: LessonContentType) =>
    type === "dialogues" || context.primary_targets.some((item) => item.content_type === type);
  const startIndex = (turnNumber - 1) % FOCUS_ROTATION.length;
  for (let offset = 0; offset < FOCUS_ROTATION.length; offset += 1) {
    const candidate = FOCUS_ROTATION[(startIndex + offset) % FOCUS_ROTATION.length];
    if (hasContent(candidate)) return candidate;
  }
  return "dialogues";
}

function pickFocusItem(context: CoachGroundingContext, type: LessonContentType, turnNumber: number): CoachGroundingItem | undefined {
  const items = context.primary_targets.filter((item) => item.content_type === type);
  return choose(items, turnNumber - 1);
}

function chooseDialogueTeacherTurn(context: CoachGroundingContext, turnNumber: number): DialogueTurn | undefined {
  const teacherTurns = context.primary_dialogue.turns.filter((turn) => turn.speaker === "teacher");
  return choose(teacherTurns, turnNumber - 1);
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
