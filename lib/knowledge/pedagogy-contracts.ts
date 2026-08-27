import type {
  CefrLevel,
  CommonErrorItem,
  ContentCounts,
  DialogueItem,
  ExpressionItem,
  ModuleId,
  ModuleInfo,
  PhraseItem,
  PronunciationItem,
  SourceInfo,
  VocabularyItem,
} from "./contracts.ts";

export type LessonItemRole = "primary_target" | "supporting_review";
export type LessonContentType = "vocabulary" | "phrases" | "dialogues" | "common_errors" | "pronunciation" | "expressions";

export interface LessonPlanInput {
  module_id: ModuleId;
  target_cefr_level: CefrLevel;
  session_seed?: string;
  session_goal?: string;
}

export interface SelectedLessonItem<T> {
  item: T;
  role: LessonItemRole;
  selection_reason: string;
}

export interface LessonShortfall {
  content_type: LessonContentType;
  requested: number;
  selected: number;
  reason: string;
}

export interface LessonSelectionCounts {
  primary: ContentCounts;
  supporting_review: ContentCounts;
  combined: ContentCounts;
}

export interface PedagogicalLessonPlan {
  plan_id: string;
  module: ModuleInfo;
  target_cefr_level: CefrLevel;
  session_seed: string;
  session_goal: string | null;
  learning_outcomes: string[];
  primary_dialogue: SelectedLessonItem<DialogueItem>;
  lesson_words: Array<SelectedLessonItem<VocabularyItem>>;
  phrases: Array<SelectedLessonItem<PhraseItem>>;
  common_errors: Array<SelectedLessonItem<CommonErrorItem>>;
  pronunciation: Array<SelectedLessonItem<PronunciationItem>>;
  expressions: Array<SelectedLessonItem<ExpressionItem>>;
  primary_target_item_ids: string[];
  supporting_review_item_ids: string[];
  source_ids: string[];
  sources: SourceInfo[];
  selection_counts: LessonSelectionCounts;
  constraints: {
    requested_counts: ContentCounts;
    allowed_levels: CefrLevel[];
    dialogue_requires_exact_level: true;
    lower_level_items_are_review_only: true;
    review_required_excluded: true;
    shortfalls: LessonShortfall[];
  };
  excluded_review_item_ids: string[];
  total_review_excluded_count: number;
}

export interface CoverageAuditRow {
  module: ModuleInfo;
  target_cefr_level: CefrLevel;
  exact_counts: ContentCounts;
  primary_level_item_count: number;
  lower_support_counts: ContentCounts;
  lower_support_item_count: number;
  is_sparse: boolean;
  scarcity_reasons: string[];
  /**
   * EXP-08A.1 — whether this module/level could be taught by a live tutor today. It is false
   * everywhere while the pack has no native en-US signoff, and it carries the extra, separate
   * reason when the context has too little exact-level content of its own (M08/B1).
   */
  live_tutor_eligible: boolean;
  live_tutor_block_reasons: string[];
}

export interface CoachGroundingItem {
  id: string;
  role: LessonItemRole;
  cefr_level: CefrLevel;
  content_type: LessonContentType;
  teaching_text: string;
  /**
   * EXP-08A.2 (QA-03 H-2) — the surface that is actually safe to hand to TTS. `teaching_text`
   * stays a short label meant for the Arabic coaching instruction (e.g. a bare word or a
   * "wrong → correct" pair); reusing it for speech produced isolated vocabulary words, raw IPA,
   * and correction arrows reaching the learner's ears. `spoken_text` is always a real spoken-form
   * sentence or word for its content_type — see grounding.ts's `spokenText()`.
   */
  spoken_text: string;
  meaning_or_guidance_ar: string;
  source_ids: string[];
  selection_reason: string;
}

export interface CoachGroundingContext {
  grounding_id: string;
  module: ModuleInfo;
  target_cefr_level: CefrLevel;
  session_goal: string | null;
  learning_outcomes: string[];
  primary_dialogue: {
    id: string;
    cefr_level: CefrLevel;
    turns: DialogueItem["turns"];
    source_ids: string[];
  };
  primary_targets: CoachGroundingItem[];
  supporting_review: CoachGroundingItem[];
  source_ids: string[];
  sources: Array<Pick<SourceInfo, "id" | "publisher" | "title" | "url">>;
  guardrails: string[];
  excluded_review_item_ids: string[];
}

export interface MockCoachExchange {
  provider: "deterministic-local-mock";
  learner_message: string;
  coach_reply_ar: string;
  coach_reply_en: string;
  grounded_item_ids: string[];
}

export interface LessonPlanResponse {
  plan: PedagogicalLessonPlan;
  coach_grounding: CoachGroundingContext;
  mock_coach_exchange: MockCoachExchange;
}
