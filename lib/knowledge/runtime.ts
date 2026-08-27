import commonErrorsJson from "../../knowledge/domain-packs/english-foundations-v1/common-errors.json" with { type: "json" };
import dialoguesJson from "../../knowledge/domain-packs/english-foundations-v1/dialogues.json" with { type: "json" };
import expressionsJson from "../../knowledge/domain-packs/english-foundations-v1/idioms-proverbs.json" with { type: "json" };
import manifestJson from "../../knowledge/domain-packs/english-foundations-v1/manifest.json" with { type: "json" };
import phrasesJson from "../../knowledge/domain-packs/english-foundations-v1/phrases.json" with { type: "json" };
import pronunciationJson from "../../knowledge/domain-packs/english-foundations-v1/pronunciation.json" with { type: "json" };
import vocabularyJson from "../../knowledge/domain-packs/english-foundations-v1/vocabulary.json" with { type: "json" };

import {
  CEFR_LEVELS,
  MODULE_IDS,
  type CefrLevel,
  type CommonErrorItem,
  type ContentCounts,
  type DialogueItem,
  type ExpressionItem,
  type KnowledgeItem,
  type KnowledgeRuntimeSummary,
  type LessonContext,
  type LiveTutorGateSummary,
  type ModuleId,
  type ModuleInfo,
  type PhraseItem,
  type PronunciationItem,
  type SourceInfo,
  type VocabularyItem,
} from "./contracts.ts";

type ContentType = "vocabulary" | "phrases" | "dialogues" | "common_errors" | "pronunciation" | "expressions";

/**
 * The review-required items retained from EXP-06A.1. The runtime treats this as a floor: later
 * stages may escalate further items to human review, and every review-required item is withheld
 * regardless of the total.
 */
const MINIMUM_REVIEW_REQUIRED = 19;

const LIVE_TUTOR_STATUSES = new Set<string>(["signed_off", "pending_native_review", "blocked"]);

interface ManifestShape {
  id: string;
  version: string;
  modules: ModuleInfo[];
  source_registry: SourceInfo[];
}

interface TypedCollections {
  vocabulary: VocabularyItem[];
  phrases: PhraseItem[];
  dialogues: DialogueItem[];
  common_errors: CommonErrorItem[];
  pronunciation: PronunciationItem[];
  expressions: ExpressionItem[];
}

const manifest = manifestJson as ManifestShape;
const collections: TypedCollections = {
  vocabulary: vocabularyJson as VocabularyItem[],
  phrases: phrasesJson as PhraseItem[],
  dialogues: dialoguesJson as DialogueItem[],
  common_errors: commonErrorsJson as CommonErrorItem[],
  pronunciation: pronunciationJson as PronunciationItem[],
  expressions: expressionsJson as ExpressionItem[],
};

const entries = (Object.entries(collections) as [ContentType, KnowledgeItem[]][]).flatMap(([type, items]) =>
  items.map((item) => ({ type, item })),
);

const itemById = new Map(entries.map(({ item }) => [item.id, item]));
const sourceById = new Map(manifest.source_registry.map((source) => [source.id, source]));
const itemsByModule = indexBy(entries, ({ item }) => item.module);
const itemsByLevel = indexBy(entries, ({ item }) => item.cefr_level);
const itemsByType = indexBy(entries, ({ type }) => type);

validatePack();

/**
 * EXP-08A.1 — the live-tutor gate, and the only place eligibility is decided.
 *
 * It requires BOTH gates to be open: the item must be usable by the deterministic runtime, and a
 * native en-US reviewer must have signed its wording off. Nothing in the pack is signed off yet,
 * so this returns false for every item and a live-tutor path built on it fails closed. That is
 * the intended default, not a bug: EXP-08A rewrote the English mechanically and no human has read
 * it since. Internal deterministic testing (06B/06C/06D/06E) deliberately does not consult this.
 */
export function isLiveTutorEligible(item: KnowledgeItem): boolean {
  return item.runtime_status === "approved" && item.live_tutor_review_status === "signed_off";
}

export function getLiveTutorGateSummary(): LiveTutorGateSummary {
  const pending = entries.filter(({ item }) => item.live_tutor_review_status === "pending_native_review");
  const blocked = entries.filter(({ item }) => item.live_tutor_review_status === "blocked");
  const signedOff = entries.filter(({ item }) => isLiveTutorEligible(item));
  return {
    live_tutor_enabled: pending.length === 0 && signedOff.length > 0,
    signed_off_count: signedOff.length,
    pending_native_review_count: pending.length,
    blocked_count: blocked.length,
    pending_native_review_item_ids: pending.map(({ item }) => item.id),
  };
}

export function getKnowledgeRuntimeSummary(): KnowledgeRuntimeSummary {
  const reviewItems = entries.filter(({ item }) => isReviewRequired(item));
  const counts = countCollections(collections);

  return {
    live_tutor_gate: getLiveTutorGateSummary(),
    pack_id: manifest.id,
    version: manifest.version,
    modules: [...manifest.modules],
    levels: CEFR_LEVELS,
    source_count: manifest.source_registry.length,
    counts,
    approved_count: counts.total - reviewItems.length,
    review_excluded_count: reviewItems.length,
    review_excluded_item_ids: reviewItems.map(({ item }) => item.id),
  };
}

export function createLessonContext(moduleId: ModuleId, cefrLevel: CefrLevel): LessonContext {
  const moduleInfo = manifest.modules.find((candidate) => candidate.id === moduleId);
  if (!moduleInfo) {
    throw new Error(`Unknown module: ${moduleId}`);
  }

  const moduleEntries = itemsByModule.get(moduleId) ?? [];
  const levelIds = new Set((itemsByLevel.get(cefrLevel) ?? []).map(({ item }) => item.id));
  const matching = moduleEntries.filter(({ item }) => levelIds.has(item.id));
  const excluded = matching.filter(({ item }) => isReviewRequired(item));
  const approved = matching.filter(({ item }) => !isReviewRequired(item));

  const selected: TypedCollections = {
    vocabulary: approvedForType<VocabularyItem>(approved, "vocabulary"),
    phrases: approvedForType<PhraseItem>(approved, "phrases"),
    dialogues: approvedForType<DialogueItem>(approved, "dialogues"),
    common_errors: approvedForType<CommonErrorItem>(approved, "common_errors"),
    pronunciation: approvedForType<PronunciationItem>(approved, "pronunciation"),
    expressions: approvedForType<ExpressionItem>(approved, "expressions"),
  };

  const linkedItemIds = uniqueSorted(
    approved.flatMap(({ item }) => item.target_item_ids ?? []).filter((id) => itemById.has(id)),
  );
  const sourceIds = uniqueSorted(approved.flatMap(({ item }) => item.source_ids));
  const allReviewItems = entries.filter(({ item }) => isReviewRequired(item));

  return {
    module: moduleInfo,
    cefr_level: cefrLevel,
    ...selected,
    counts: countCollections(selected),
    linked_item_ids: linkedItemIds,
    source_ids: sourceIds,
    sources: sourceIds.map((id) => sourceById.get(id)).filter((source): source is SourceInfo => Boolean(source)),
    excluded_review_count: excluded.length,
    excluded_review_item_ids: excluded.map(({ item }) => item.id),
    total_review_excluded_count: allReviewItems.length,
    total_review_excluded_item_ids: allReviewItems.map(({ item }) => item.id),
    live_tutor_eligible_item_ids: approved.filter(({ item }) => isLiveTutorEligible(item)).map(({ item }) => item.id),
    live_tutor_pending_item_ids: approved.filter(({ item }) => !isLiveTutorEligible(item)).map(({ item }) => item.id),
  };
}

export function getItemById(id: string): KnowledgeItem | undefined {
  return itemById.get(id);
}

function approvedForType<T extends KnowledgeItem>(
  selected: Array<{ type: ContentType; item: KnowledgeItem }>,
  type: ContentType,
): T[] {
  return selected.filter((entry) => entry.type === type).map(({ item }) => item as T);
}

function isReviewRequired(item: KnowledgeItem): boolean {
  const legacyFlag = (item as KnowledgeItem & { review_required?: boolean }).review_required === true;
  return item.runtime_status === "review_required" || item.needs_native_review === true || legacyFlag;
}

function countCollections(value: TypedCollections): ContentCounts {
  const counts = {
    vocabulary: value.vocabulary.length,
    phrases: value.phrases.length,
    dialogues: value.dialogues.length,
    common_errors: value.common_errors.length,
    pronunciation: value.pronunciation.length,
    expressions: value.expressions.length,
  };
  return { ...counts, total: Object.values(counts).reduce((sum, count) => sum + count, 0) };
}

function indexBy<T, K>(values: T[], key: (value: T) => K): Map<K, T[]> {
  const index = new Map<K, T[]>();
  for (const value of values) {
    const bucketKey = key(value);
    const bucket = index.get(bucketKey) ?? [];
    bucket.push(value);
    index.set(bucketKey, bucket);
  }
  return index;
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

function validatePack(): void {
  if (manifest.modules.length !== MODULE_IDS.length || manifest.source_registry.length !== 13) {
    throw new Error("English foundations manifest has unexpected module or source counts.");
  }
  if (entries.length !== 384 || itemById.size !== entries.length) {
    throw new Error("English foundations content must contain 384 uniquely identified items.");
  }

  const moduleIds = new Set<string>(MODULE_IDS);
  const levelIds = new Set<string>(CEFR_LEVELS);
  for (const { item } of entries) {
    if (!moduleIds.has(item.module) || !levelIds.has(item.cefr_level)) {
      throw new Error(`Invalid module or CEFR level on ${item.id}.`);
    }
    if (!Array.isArray(item.source_ids) || item.source_ids.some((id) => !sourceById.has(id))) {
      throw new Error(`Unknown source reference on ${item.id}.`);
    }
    if ((item.target_item_ids ?? []).some((id) => !itemById.has(id))) {
      throw new Error(`Broken target_item_ids relationship on ${item.id}.`);
    }
    // EXP-08A.1: the live-tutor gate must exist on every item, and a withheld item can never be
    // anything but blocked for live use.
    if (!LIVE_TUTOR_STATUSES.has(item.live_tutor_review_status)) {
      throw new Error(`Missing or invalid live_tutor_review_status on ${item.id}.`);
    }
    if (isReviewRequired(item) && item.live_tutor_review_status !== "blocked") {
      throw new Error(`${item.id} is withheld from the runtime but is not blocked for live tutoring.`);
    }
  }

  // EXP-08A: the retained review set is a floor, not a fixed count. A later stage may honestly
  // escalate an item to human review, and the runtime must keep withholding all of them rather
  // than refusing to load. Approving fewer than the retained 19 is still a hard failure.
  const reviewCount = entries.filter(({ item }) => isReviewRequired(item)).length;
  if (reviewCount < MINIMUM_REVIEW_REQUIRED) {
    throw new Error(`Expected at least ${MINIMUM_REVIEW_REQUIRED} review-required items, received ${reviewCount}.`);
  }

  for (const type of Object.keys(collections) as ContentType[]) {
    if (!itemsByType.has(type)) {
      throw new Error(`Missing content type index: ${type}.`);
    }
  }
}
