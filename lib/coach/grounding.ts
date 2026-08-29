import type { KnowledgeItem } from "../knowledge/contracts.ts";
import type {
  CoachGroundingContext,
  CoachGroundingItem,
  LessonContentType,
  MockCoachExchange,
  PedagogicalLessonPlan,
  SelectedLessonItem,
} from "../knowledge/pedagogy-contracts.ts";

export function createCoachGroundingContext(plan: PedagogicalLessonPlan): CoachGroundingContext {
  const selected = [
    ...plan.lesson_words.map((item) => ground(item, "vocabulary")),
    ...plan.phrases.map((item) => ground(item, "phrases")),
    ...plan.common_errors.map((item) => ground(item, "common_errors")),
    ...plan.pronunciation.map((item) => ground(item, "pronunciation")),
    ...plan.expressions.map((item) => ground(item, "expressions")),
  ];
  return {
    grounding_id: `grounding-${plan.plan_id}`,
    module: plan.module,
    target_cefr_level: plan.target_cefr_level,
    session_goal: plan.session_goal,
    learning_outcomes: plan.learning_outcomes,
    primary_dialogue: {
      id: plan.primary_dialogue.item.id,
      cefr_level: plan.primary_dialogue.item.cefr_level,
      turns: plan.primary_dialogue.item.turns,
      source_ids: plan.primary_dialogue.item.source_ids,
    },
    primary_targets: selected.filter((item) => item.role === "primary_target"),
    supporting_review: selected.filter((item) => item.role === "supporting_review"),
    source_ids: plan.source_ids,
    sources: plan.sources.map(({ id, publisher, title, url }) => ({ id, publisher, title, url })),
    guardrails: [
      "Use only the selected items, dialogue turns, outcomes, and sources in this grounding context.",
      "Do not invent a grammar rule, correction, pronunciation claim, item id, source, or cultural equivalence.",
      "Treat every supporting_review item as prior knowledge review, never as a new target at the learner level.",
      "If the context does not support a correction, say that the available lesson evidence is insufficient.",
      "Never request or receive the complete knowledge pack; this context is the maximum allowed knowledge scope.",
    ],
    excluded_review_item_ids: plan.excluded_review_item_ids,
  };
}

export function runDeterministicMockCoach(context: CoachGroundingContext): MockCoachExchange {
  const learnerTurn = context.primary_dialogue.turns.find((turn) => turn.speaker === "learner") ?? context.primary_dialogue.turns[0];
  const firstTarget = context.primary_targets[0];
  return {
    provider: "deterministic-local-mock",
    learner_message: learnerTurn?.display_text ?? "Practice the lesson target.",
    coach_reply_ar: firstTarget
      ? `تدريب محلي فقط: استخدم العنصر ${firstTarget.id} ضمن هدف الدرس، ولا تضف قاعدة غير موجودة في السياق.`
      : "تدريب محلي فقط: اتبع الحوار الأساسي دون إضافة محتوى.",
    coach_reply_en: firstTarget ? `Practice the grounded target: ${firstTarget.teaching_text}` : "Practice the primary dialogue.",
    grounded_item_ids: [context.primary_dialogue.id, ...context.primary_targets.slice(0, 2).map((item) => item.id)],
  };
}

/**
 * EXP-09 (Saudi Tutor Style Pack v1, §C/§D) — how an Arabic tutor line names this item.
 * `teaching_text` on its own is a bare label ("from", "city", "please /pliːz/"), so the previous
 * tutor line dropped an untranslated English token — or raw IPA — into an Arabic sentence and
 * called it an explanation. The pack already carries a checked Arabic gloss for every content
 * type in `meaning_or_guidance_ar`, so the tutor line reuses it instead of inventing one. Kept
 * here, beside `teachingText`/`spokenText`/`guidanceText`, so the per-type switch lives in one
 * place; `lib/session` reuses it for the session summary's next-focus line.
 *
 * `common_errors` is deliberately absent: its tutor line needs a softened correction frame
 * ("خلنا ننتبه لنقطة بسيطة") rather than a "practise this" frame, so the caller supplies it.
 */
export function describeGroundingItemAr(item: CoachGroundingItem): string {
  const gloss = item.meaning_or_guidance_ar.trim();
  if (item.content_type === "vocabulary") return `كلمة ${item.teaching_text}، ومعناها ${gloss}`;
  if (item.content_type === "phrases") return `العبارة: ${item.teaching_text} يعني ${gloss}`;
  if (item.content_type === "pronunciation") return `نطق كلمة ${item.spoken_text}`;
  if (item.content_type === "expressions") return `التعبير: ${item.teaching_text} يعني ${gloss}`;
  return item.teaching_text;
}

function ground<T extends KnowledgeItem>(selected: SelectedLessonItem<T>, type: LessonContentType): CoachGroundingItem {
  return {
    id: selected.item.id,
    role: selected.role,
    cefr_level: selected.item.cefr_level,
    content_type: type,
    teaching_text: teachingText(selected.item, type),
    spoken_text: spokenText(selected.item, type),
    meaning_or_guidance_ar: guidanceText(selected.item, type),
    source_ids: selected.item.source_ids,
    selection_reason: selected.selection_reason,
  };
}

function teachingText(item: KnowledgeItem, type: LessonContentType): string {
  const value = item as unknown as Record<string, unknown>;
  if (type === "vocabulary") return String(value.word);
  if (type === "phrases") return String(value.display_text);
  if (type === "common_errors") return `${String(value.wrong)} → ${String(value.correct)}`;
  if (type === "pronunciation") return `${String(value.word)} ${String(value.ipa_en_us)}`;
  return String(value.expression_en);
}

function spokenText(item: KnowledgeItem, type: LessonContentType): string {
  const value = item as unknown as Record<string, unknown>;
  if (type === "vocabulary") return String(value.example_en);
  if (type === "phrases") return String(value.display_text);
  if (type === "common_errors") return String(value.correct);
  if (type === "pronunciation") return String(value.word);
  return String(value.example_en ?? value.expression_en);
}

function guidanceText(item: KnowledgeItem, type: LessonContentType): string {
  const value = item as unknown as Record<string, unknown>;
  if (type === "vocabulary" || type === "phrases") return String(value.meaning_ar);
  if (type === "common_errors") return String(value.explanation_ar);
  if (type === "pronunciation") return String(value.coaching_tip_ar);
  return String(value.actual_meaning_ar);
}
