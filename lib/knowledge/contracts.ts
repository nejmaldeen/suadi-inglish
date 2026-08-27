export const MODULE_IDS = ["M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08"] as const;
export const CEFR_LEVELS = ["A1", "A2", "B1"] as const;

export type ModuleId = (typeof MODULE_IDS)[number];
export type CefrLevel = (typeof CEFR_LEVELS)[number];
export type RuntimeStatus = "approved" | "review_required";

/**
 * EXP-08A.1 — the native-signoff gate, kept separate from {@link RuntimeStatus} on purpose.
 *
 * `runtime_status` answers "may the internal deterministic runtime use this item?".
 * It has never meant "a native speaker approved this wording", but QA-02 found it being read
 * that way: all 24 dialogues EXP-08A rewrote were `approved` with `needs_native_review: false`,
 * while the handoff still listed a native en-US read as an outstanding condition.
 *
 * `live_tutor_review_status` answers the other question. Live tutoring requires
 * `runtime_status === "approved"` AND `live_tutor_review_status === "signed_off"`, so a gate
 * built on it fails closed while content is pending — which is the state of the whole pack today.
 */
export type LiveTutorReviewStatus = "signed_off" | "pending_native_review" | "blocked";

export interface ModuleInfo {
  id: ModuleId;
  slug: string;
  title_ar: string;
}

export interface SourceInfo {
  id: string;
  publisher: string;
  title: string;
  url: string;
  kind: string;
  used_for: string;
  accessed_at: string;
}

export interface KnowledgeItem {
  id: string;
  module: ModuleId;
  cefr_level: CefrLevel;
  intent: string;
  formality: string;
  tags: string[];
  source_ids: string[];
  evidence_status: string;
  evidence_note: string;
  needs_native_review: boolean;
  native_review_note: string | null;
  runtime_status: RuntimeStatus;
  /** Whether a native en-US reviewer has cleared this item for live tutoring. */
  live_tutor_review_status: LiveTutorReviewStatus;
  /** Why the item carries that status, written down so the debt is followable from the data. */
  live_tutor_review_note: string;
  target_item_ids?: string[];
}

export interface VocabularyItem extends KnowledgeItem {
  word: string;
  meaning_ar: string;
  explanation_ar_saudi: string;
  example_en: string;
}

export interface PhraseItem extends KnowledgeItem {
  display_text: string;
  tts_text: string;
  meaning_ar: string;
  explanation_ar_saudi: string;
  target_item_ids: string[];
}

export interface DialogueTurn {
  speaker: "teacher" | "learner";
  display_text: string;
  tts_text: string;
  meaning_ar: string;
}

export interface DialogueItem extends KnowledgeItem {
  learning_outcomes: string[];
  /** The single situation the exchange stays inside. */
  situation: string;
  teacher_role?: string;
  learner_role?: string;
  turns: DialogueTurn[];
  target_item_ids: string[];
  follow_up: string;
}

export interface CommonErrorItem extends KnowledgeItem {
  error_type: string;
  wrong: string;
  correct: string;
  explanation_ar: string;
  corrective_feedback: string;
  evidence_scope: string;
  target_item_ids: string[];
}

export interface PronunciationItem extends KnowledgeItem {
  word: string;
  ipa_en_us: string;
  arpabet: string;
  sound_focus: string;
  /** Which kind of drill this entry actually is. */
  drill_type?: "minimal-pair" | "stress-placement" | "contrast-buildup";
  target_words: string[];
  /** True minimal pairs only — one phoneme apart. May be empty. */
  minimal_pairs: string[];
  /** Build-ups and segment-addition contrasts that are not minimal pairs. */
  contrast_drills?: string[];
  /** Stress-placement comparisons, which are never minimal pairs. */
  stress_drills?: string[];
  saudi_learner_challenge: string;
  coaching_tip_ar: string;
}

export interface ExpressionItem extends KnowledgeItem {
  expression_en: string;
  literal_meaning_ar: string;
  actual_meaning_ar: string;
  approximate_equivalent_ar: string;
}

export interface ContentCounts {
  vocabulary: number;
  phrases: number;
  dialogues: number;
  common_errors: number;
  pronunciation: number;
  expressions: number;
  total: number;
}

export interface LessonContext {
  module: ModuleInfo;
  cefr_level: CefrLevel;
  vocabulary: VocabularyItem[];
  phrases: PhraseItem[];
  dialogues: DialogueItem[];
  common_errors: CommonErrorItem[];
  pronunciation: PronunciationItem[];
  expressions: ExpressionItem[];
  counts: ContentCounts;
  linked_item_ids: string[];
  source_ids: string[];
  sources: SourceInfo[];
  excluded_review_count: number;
  excluded_review_item_ids: string[];
  total_review_excluded_count: number;
  total_review_excluded_item_ids: string[];
  /** Approved items in this context that a native en-US reviewer has signed off for live use. */
  live_tutor_eligible_item_ids: string[];
  /** Approved items usable by the internal deterministic runtime but not yet cleared for live use. */
  live_tutor_pending_item_ids: string[];
}

export interface LiveTutorGateSummary {
  /** True only when every approved item carries a native signoff. */
  live_tutor_enabled: boolean;
  signed_off_count: number;
  pending_native_review_count: number;
  blocked_count: number;
  pending_native_review_item_ids: string[];
}

export interface KnowledgeRuntimeSummary {
  pack_id: string;
  version: string;
  modules: ModuleInfo[];
  levels: readonly CefrLevel[];
  source_count: number;
  counts: ContentCounts;
  approved_count: number;
  review_excluded_count: number;
  review_excluded_item_ids: string[];
  live_tutor_gate: LiveTutorGateSummary;
}


export interface FishExportFile {
  module_id: ModuleId;
  file: string;
  item_count: number;
  size_bytes: number;
  sha256: string;
}

export interface FishExportManifest {
  export_id: string;
  format: string;
  source_pack: {
    id: string;
    version: string;
    stage: string;
    source_snapshot_date: string;
  };
  generated_by: string;
  total_item_count: number;
  excluded_review_count: number;
  files: FishExportFile[];
}
export function isModuleId(value: string): value is ModuleId {
  return MODULE_IDS.includes(value as ModuleId);
}

export function isCefrLevel(value: string): value is CefrLevel {
  return CEFR_LEVELS.includes(value as CefrLevel);
}
