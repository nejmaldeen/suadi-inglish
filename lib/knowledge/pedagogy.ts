import {
  CEFR_LEVELS,
  MODULE_IDS,
  type CefrLevel,
  type ContentCounts,
  type KnowledgeItem,
  type LessonContext,
  type ModuleId,
  type SourceInfo,
} from "./contracts.ts";
import type {
  CoverageAuditRow,
  LessonContentType,
  LessonPlanInput,
  LessonShortfall,
  PedagogicalLessonPlan,
  SelectedLessonItem,
} from "./pedagogy-contracts.ts";
import { createLessonContext, getLiveTutorGateSummary } from "./runtime.ts";

/**
 * EXP-08A.1 (QA-02 §15) — the categories a live lesson cannot be built from lower levels.
 * M08/B1 has zero approved exact-level phrases and zero approved exact-level common errors, so a
 * lesson there is composed almost entirely from A1/A2 supporting review. The composer backfills
 * and stays shortfall-free, which is correct for internal testing but must not be mistaken for
 * "M08 is a complete B1 module". The audit therefore records the block explicitly.
 */
const LIVE_TUTOR_EXACT_LEVEL_CRITICAL: LessonContentType[] = ["phrases", "common_errors"];

const REQUESTED_COUNTS: ContentCounts = {
  vocabulary: 8,
  phrases: 4,
  dialogues: 1,
  common_errors: 2,
  pronunciation: 2,
  expressions: 1,
  total: 18,
};
const LEVEL_RANK: Record<CefrLevel, number> = { A1: 0, A2: 1, B1: 2 };

export class PedagogyValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PedagogyValidationError";
  }
}

export function getCompatibleSessionGoals(moduleId: ModuleId): string[] {
  return uniqueSorted(CEFR_LEVELS.flatMap((level) => {
    const context = createLessonContext(moduleId, level);
    return allContextItems(context).map((item) => item.intent);
  }));
}

export function createPedagogicalLessonPlan(input: LessonPlanInput): PedagogicalLessonPlan {
  const seed = input.session_seed?.trim() || `${input.module_id}-${input.target_cefr_level}-default`;
  const sessionGoal = input.session_goal?.trim() || null;
  const compatibleGoals = getCompatibleSessionGoals(input.module_id);
  if (sessionGoal && !compatibleGoals.includes(sessionGoal)) {
    throw new PedagogyValidationError("session_goal is not compatible with the selected module.");
  }

  const targetContext = createLessonContext(input.module_id, input.target_cefr_level);
  const lowerLevels = CEFR_LEVELS.filter((level) => LEVEL_RANK[level] < LEVEL_RANK[input.target_cefr_level]);
  const lowerContexts = lowerLevels.map((level) => createLessonContext(input.module_id, level));
  const allowedContexts = [targetContext, ...lowerContexts];

  const primaryDialogue = choose(targetContext.dialogues, 1, seed, "dialogues", sessionGoal)[0];
  if (!primaryDialogue) throw new PedagogyValidationError("An exact-level primary dialogue is required.");

  const words = composeCategory(targetContext.vocabulary, lowerContexts.flatMap((value) => value.vocabulary), REQUESTED_COUNTS.vocabulary, seed, "vocabulary", sessionGoal);
  const phrases = composeCategory(targetContext.phrases, lowerContexts.flatMap((value) => value.phrases), REQUESTED_COUNTS.phrases, seed, "phrases", sessionGoal);
  const errors = composeCategory(targetContext.common_errors, lowerContexts.flatMap((value) => value.common_errors), REQUESTED_COUNTS.common_errors, seed, "common_errors", sessionGoal);
  const pronunciation = composeCategory(targetContext.pronunciation, lowerContexts.flatMap((value) => value.pronunciation), REQUESTED_COUNTS.pronunciation, seed, "pronunciation", sessionGoal);
  const expressions = composeCategory(targetContext.expressions, lowerContexts.flatMap((value) => value.expressions), REQUESTED_COUNTS.expressions, seed, "expressions", sessionGoal);
  const selectedDialogue = wrapPrimary(primaryDialogue, "dialogues", sessionGoal);

  const primaryItems = [
    ...words.filter(isPrimary), ...phrases.filter(isPrimary), selectedDialogue,
    ...errors.filter(isPrimary), ...pronunciation.filter(isPrimary), ...expressions.filter(isPrimary),
  ];
  const supportingItems = [
    ...words.filter(isSupporting), ...phrases.filter(isSupporting),
    ...errors.filter(isSupporting), ...pronunciation.filter(isSupporting), ...expressions.filter(isSupporting),
  ];
  const allSelected = [...primaryItems, ...supportingItems];
  const sourceIds = uniqueSorted(allSelected.flatMap(({ item }) => item.source_ids));
  const sourceMap = new Map(allowedContexts.flatMap((context) => context.sources).map((source) => [source.id, source]));
  const selectionCounts = {
    primary: countSelected(primaryItems),
    supporting_review: countSelected(supportingItems),
    combined: countSelected(allSelected),
  };
  const shortfalls = buildShortfalls(selectionCounts.combined);
  const excludedReviewIds = uniqueSorted(allowedContexts.flatMap((context) => context.excluded_review_item_ids));

  return {
    plan_id: `lesson-${input.module_id}-${input.target_cefr_level}-${hashString(seed).toString(16).padStart(8, "0")}`,
    module: targetContext.module,
    target_cefr_level: input.target_cefr_level,
    session_seed: seed,
    session_goal: sessionGoal,
    learning_outcomes: [...primaryDialogue.learning_outcomes],
    primary_dialogue: selectedDialogue,
    lesson_words: words,
    phrases,
    common_errors: errors,
    pronunciation,
    expressions,
    primary_target_item_ids: uniqueSorted(primaryItems.map(({ item }) => item.id)),
    supporting_review_item_ids: uniqueSorted(supportingItems.map(({ item }) => item.id)),
    source_ids: sourceIds,
    sources: sourceIds.map((id) => sourceMap.get(id)).filter((source): source is SourceInfo => Boolean(source)),
    selection_counts: selectionCounts,
    constraints: {
      requested_counts: REQUESTED_COUNTS,
      allowed_levels: [input.target_cefr_level, ...lowerLevels],
      dialogue_requires_exact_level: true,
      lower_level_items_are_review_only: true,
      review_required_excluded: true,
      shortfalls,
    },
    excluded_review_item_ids: excludedReviewIds,
    total_review_excluded_count: targetContext.total_review_excluded_count,
  };
}

export function auditLessonCoverage(): CoverageAuditRow[] {
  const gate = getLiveTutorGateSummary();
  return MODULE_IDS.flatMap((moduleId) => CEFR_LEVELS.map((targetLevel) => {
    const exact = createLessonContext(moduleId, targetLevel);
    const lower = CEFR_LEVELS
      .filter((level) => LEVEL_RANK[level] < LEVEL_RANK[targetLevel])
      .map((level) => createLessonContext(moduleId, level));
    const lowerCounts = sumCounts(lower.map((context) => context.counts));
    const scarcityReasons = categoryEntries().filter(([type]) => type !== "expressions").flatMap(([type, requested]) => {
      const available = exact.counts[type];
      return available < requested ? [`${type}: ${available}/${requested} exact-level items`] : [];
    });
    const liveTutorBlockReasons: string[] = [];
    if (!gate.live_tutor_enabled) {
      liveTutorBlockReasons.push(
        `native en-US signoff is outstanding for ${gate.pending_native_review_count} approved items; no item in the pack is signed_off`,
      );
    }
    for (const type of LIVE_TUTOR_EXACT_LEVEL_CRITICAL) {
      if (exact.counts[type] === 0) {
        liveTutorBlockReasons.push(
          `insufficient exact-level coverage: ${type} is 0 at ${targetLevel}, so a live lesson would rest entirely on lower-level supporting review`,
        );
      }
    }
    return {
      module: exact.module,
      target_cefr_level: targetLevel,
      exact_counts: exact.counts,
      primary_level_item_count: exact.counts.total,
      lower_support_counts: lowerCounts,
      lower_support_item_count: lowerCounts.total,
      is_sparse: scarcityReasons.length > 0,
      scarcity_reasons: scarcityReasons,
      live_tutor_eligible: liveTutorBlockReasons.length === 0,
      live_tutor_block_reasons: liveTutorBlockReasons,
    };
  }));
}

function composeCategory<T extends KnowledgeItem>(
  primaryPool: T[], supportPool: T[], limit: number, seed: string, type: LessonContentType, goal: string | null,
): Array<SelectedLessonItem<T>> {
  const primary = choose(primaryPool, limit, seed, type, goal).map((item) => wrapPrimary(item, type, goal));
  const remaining = Math.max(0, limit - primary.length);
  const support = chooseSupporting(supportPool, remaining, seed, type, goal).map((item) => ({
    item,
    role: "supporting_review" as const,
    selection_reason: `Selected from ${item.cefr_level} only as supporting_review to reinforce the ${type} target; it is never presented as a new target-level objective.`,
  }));
  return [...primary, ...support];
}

function wrapPrimary<T extends KnowledgeItem>(item: T, type: LessonContentType, goal: string | null): SelectedLessonItem<T> {
  const goalReason = goal && item.intent === goal ? ` and directly supports session_goal '${goal}'` : "";
  return {
    item,
    role: "primary_target",
    selection_reason: `Selected as an exact-level ${type} target${goalReason}.`,
  };
}

function choose<T extends KnowledgeItem>(items: T[], limit: number, seed: string, type: string, goal: string | null): T[] {
  return [...items].sort((left, right) => compareItems(left, right, seed, type, goal, false)).slice(0, limit);
}

function chooseSupporting<T extends KnowledgeItem>(items: T[], limit: number, seed: string, type: string, goal: string | null): T[] {
  return [...items].sort((left, right) => compareItems(left, right, seed, type, goal, true)).slice(0, limit);
}

function compareItems(left: KnowledgeItem, right: KnowledgeItem, seed: string, type: string, goal: string | null, preferHigher: boolean): number {
  if (preferHigher && LEVEL_RANK[left.cefr_level] !== LEVEL_RANK[right.cefr_level]) {
    return LEVEL_RANK[right.cefr_level] - LEVEL_RANK[left.cefr_level];
  }
  const leftGoal = goal && left.intent === goal ? 1 : 0;
  const rightGoal = goal && right.intent === goal ? 1 : 0;
  if (leftGoal !== rightGoal) return rightGoal - leftGoal;
  const leftRank = hashString(`${seed}|${type}|${left.id}`);
  const rightRank = hashString(`${seed}|${type}|${right.id}`);
  return leftRank - rightRank || left.id.localeCompare(right.id);
}

function countSelected(items: Array<SelectedLessonItem<KnowledgeItem>>): ContentCounts {
  const counts = emptyCounts();
  for (const { item } of items) counts[typeFromId(item.id)] += 1;
  counts.total = counts.vocabulary + counts.phrases + counts.dialogues + counts.common_errors + counts.pronunciation + counts.expressions;
  return counts;
}

function typeFromId(id: string): Exclude<keyof ContentCounts, "total"> {
  if (id.startsWith("vocab-")) return "vocabulary";
  if (id.startsWith("phrase-")) return "phrases";
  if (id.startsWith("dialogue-")) return "dialogues";
  if (id.startsWith("error-")) return "common_errors";
  if (id.startsWith("pronunciation-")) return "pronunciation";
  return "expressions";
}

function buildShortfalls(counts: ContentCounts): LessonShortfall[] {
  return categoryEntries().filter(([type]) => type !== "expressions").flatMap(([type, requested]) => counts[type] < requested ? [{
    content_type: type,
    requested,
    selected: counts[type],
    reason: "All approved target-level and permitted lower-level review items were exhausted; no content was invented.",
  }] : []);
}

function categoryEntries(): Array<[LessonContentType, number]> {
  return [
    ["vocabulary", REQUESTED_COUNTS.vocabulary], ["phrases", REQUESTED_COUNTS.phrases],
    ["dialogues", REQUESTED_COUNTS.dialogues], ["common_errors", REQUESTED_COUNTS.common_errors],
    ["pronunciation", REQUESTED_COUNTS.pronunciation], ["expressions", REQUESTED_COUNTS.expressions],
  ];
}

function allContextItems(context: LessonContext): KnowledgeItem[] {
  return [...context.vocabulary, ...context.phrases, ...context.dialogues, ...context.common_errors, ...context.pronunciation, ...context.expressions];
}

function isPrimary<T extends KnowledgeItem>(selected: SelectedLessonItem<T>): boolean {
  return selected.role === "primary_target";
}
function isSupporting<T extends KnowledgeItem>(selected: SelectedLessonItem<T>): boolean {
  return selected.role === "supporting_review";
}
function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}
function emptyCounts(): ContentCounts {
  return { vocabulary: 0, phrases: 0, dialogues: 0, common_errors: 0, pronunciation: 0, expressions: 0, total: 0 };
}
function sumCounts(counts: ContentCounts[]): ContentCounts {
  const total = emptyCounts();
  for (const value of counts) for (const key of Object.keys(total) as Array<keyof ContentCounts>) total[key] += value[key];
  return total;
}
function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
