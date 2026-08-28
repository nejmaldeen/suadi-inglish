import type { GroundedCoachCorrection, GroundedCoachResponse } from "../coach/grounded-contracts.ts";
import {
  isCefrLevel,
  isModuleId,
  type CefrLevel,
  type ModuleId,
} from "../knowledge/contracts.ts";

export const MAX_GROUNDED_SESSION_TURNS = 6;
export const MAX_GROUNDED_SESSION_REQUEST_BYTES = 65_536;
export const MAX_SESSION_SUMMARY_CORRECTIONS = 3;
export const MAX_SESSION_SUMMARY_VOCABULARY = 5;
export const MAX_SESSION_SUMMARY_STRENGTHS = 5;

export type GroundedLearningSessionStatus = "ready" | "active" | "completed" | "review";
export type GroundedSessionCompletionReason = "learner_finished" | "max_turns_reached";
export type GroundedSessionActionName = "start" | "submit_turn" | "complete" | "get_review";

export interface GroundedSessionTurn {
  turn_number: number;
  logical_at: number;
  learner_transcript: string;
  coach_response: GroundedCoachResponse;
}

export type GroundedSessionCorrection = GroundedCoachCorrection;

export interface GroundedSummaryVocabularyItem {
  item_id: string;
  word: string;
  meaning_ar: string;
  example_en: string;
  source_ids: string[];
}

export interface GroundedLessonGoalCompletion {
  completed_primary_targets: number;
  total_primary_targets: number;
  percent: number;
}

export interface GroundedSessionSummary {
  schema_version: "grounded-session-summary-v1";
  overall_score: number;
  score_basis: "textual-learning-evidence-only";
  pronunciation_score: null;
  score_note_ar: string;
  summary_ar: string;
  strengths: string[];
  corrections: GroundedSessionCorrection[];
  vocabulary: GroundedSummaryVocabularyItem[];
  next_focus: {
    item_ids: string[];
    guidance_ar: string;
  };
  practiced_item_ids: string[];
  practiced_primary_target_item_ids: string[];
  supporting_review_item_ids: string[];
  source_ids: string[];
  lesson_goal_completion: GroundedLessonGoalCompletion;
  turn_count: number;
  completion_reason: GroundedSessionCompletionReason;
}

export interface GroundedLearningSession {
  session_id: string;
  module_id: ModuleId;
  cefr_level: CefrLevel;
  session_seed: string;
  plan_id: string;
  grounding_id: string;
  status: GroundedLearningSessionStatus;
  turn_number: number;
  logical_started_at: 0;
  logical_completed_at: number | null;
  turns: GroundedSessionTurn[];
  corrections: GroundedSessionCorrection[];
  used_target_item_ids: string[];
  used_supporting_review_item_ids: string[];
  source_ids: string[];
  completion_reason: GroundedSessionCompletionReason | null;
  final_summary: GroundedSessionSummary | null;
}

export interface StartGroundedSessionAction {
  action: "start";
  module_id: ModuleId;
  cefr_level: CefrLevel;
  session_seed: string;
}

export interface SubmitGroundedSessionTurnAction {
  action: "submit_turn";
  session: GroundedLearningSession;
  learner_transcript: string;
  expected_turn_number: number;
}

export interface CompleteGroundedSessionAction {
  action: "complete";
  session: GroundedLearningSession;
  reason: "learner_finished";
}

export interface GetGroundedSessionReviewAction {
  action: "get_review";
  session: GroundedLearningSession;
}

export type GroundedSessionAction =
  | StartGroundedSessionAction
  | SubmitGroundedSessionTurnAction
  | CompleteGroundedSessionAction
  | GetGroundedSessionReviewAction;

const SESSION_KEYS = [
  "session_id", "module_id", "cefr_level", "session_seed", "plan_id", "grounding_id",
  "status", "turn_number", "logical_started_at", "logical_completed_at", "turns", "corrections",
  "used_target_item_ids", "used_supporting_review_item_ids", "source_ids", "completion_reason", "final_summary",
] as const;

export class GroundedSessionValidationError extends Error {
  readonly code: string;

  constructor(message: string, code = "invalid_request") {
    super(message);
    this.name = "GroundedSessionValidationError";
    this.code = code;
  }
}

export function parseGroundedSessionAction(value: unknown): GroundedSessionAction {
  if (!isRecord(value) || typeof value.action !== "string") fail("A grounded session action is required.");
  if (value.action === "start") {
    onlyKeys(value, ["action", "module_id", "cefr_level", "session_seed"]);
    return {
      action: "start",
      module_id: moduleId(value.module_id),
      cefr_level: cefrLevel(value.cefr_level),
      session_seed: sessionSeed(value.session_seed),
    };
  }
  if (value.action === "submit_turn") {
    onlyKeys(value, ["action", "session", "learner_transcript", "expected_turn_number"]);
    if (!Number.isInteger(value.expected_turn_number) || Number(value.expected_turn_number) < 1 ||
      Number(value.expected_turn_number) > MAX_GROUNDED_SESSION_TURNS) fail("Invalid expected_turn_number.");
    return {
      action: "submit_turn",
      session: parseSessionSnapshot(value.session),
      learner_transcript: boundedText(value.learner_transcript, 600, "learner_transcript"),
      expected_turn_number: Number(value.expected_turn_number),
    };
  }
  if (value.action === "complete") {
    onlyKeys(value, ["action", "session", "reason"]);
    if (value.reason !== "learner_finished") fail("Invalid completion reason.");
    return { action: "complete", session: parseSessionSnapshot(value.session), reason: value.reason };
  }
  if (value.action === "get_review") {
    onlyKeys(value, ["action", "session"]);
    return { action: "get_review", session: parseSessionSnapshot(value.session) };
  }
  fail("Unknown grounded session action.");
}

/**
 * Safe entry point for callers outside this module (INT-P03's TTS bridge) that
 * need to parse a client-supplied session snapshot without duplicating the
 * validation this file already owns.
 */
export function parseGroundedSessionSnapshot(value: unknown): GroundedLearningSession {
  return parseSessionSnapshot(value);
}

function parseSessionSnapshot(value: unknown): GroundedLearningSession {
  if (!isRecord(value)) fail("Invalid session snapshot.", "invalid_session_snapshot");
  onlyKeys(value, SESSION_KEYS, "invalid_session_snapshot");
  moduleId(value.module_id, "invalid_session_snapshot");
  cefrLevel(value.cefr_level, "invalid_session_snapshot");
  sessionSeed(value.session_seed, "invalid_session_snapshot");
  if (typeof value.session_id !== "string" || typeof value.plan_id !== "string" ||
    typeof value.grounding_id !== "string") fail("Invalid session identifiers.", "invalid_session_snapshot");
  const status = value.status;
  if (status !== "ready" && status !== "active" && status !== "completed" && status !== "review") {
    fail("Invalid session status.", "invalid_session_snapshot");
  }
  if (!Number.isInteger(value.turn_number) || Number(value.turn_number) < 0 ||
    Number(value.turn_number) > MAX_GROUNDED_SESSION_TURNS || value.logical_started_at !== 0 ||
    !(value.logical_completed_at === null || Number.isInteger(value.logical_completed_at))) {
    fail("Invalid logical session position.", "invalid_session_snapshot");
  }
  if (!Array.isArray(value.turns) || value.turns.length > MAX_GROUNDED_SESSION_TURNS ||
    !Array.isArray(value.corrections) || !stringArray(value.used_target_item_ids) ||
    !stringArray(value.used_supporting_review_item_ids) || !stringArray(value.source_ids)) {
    fail("Invalid session collections.", "invalid_session_snapshot");
  }
  for (const turn of value.turns) {
    if (!isRecord(turn) || !hasExactKeys(turn, ["turn_number", "logical_at", "learner_transcript", "coach_response"]) ||
      !Number.isInteger(turn.turn_number) || !Number.isInteger(turn.logical_at) ||
      typeof turn.learner_transcript !== "string" || !turn.learner_transcript.trim() ||
      turn.learner_transcript.trim().length > 600 || !isRecord(turn.coach_response)) {
      fail("Invalid session turn snapshot.", "invalid_session_snapshot");
    }
  }
  if (!(value.completion_reason === null || value.completion_reason === "learner_finished" ||
    value.completion_reason === "max_turns_reached") ||
    !(value.final_summary === null || isRecord(value.final_summary))) {
    fail("Invalid session completion snapshot.", "invalid_session_snapshot");
  }
  return value as unknown as GroundedLearningSession;
}

function moduleId(value: unknown, code?: string): ModuleId {
  if (typeof value !== "string" || !isModuleId(value)) fail("Invalid module_id.", code);
  return value;
}

function cefrLevel(value: unknown, code?: string): CefrLevel {
  if (typeof value !== "string" || !isCefrLevel(value)) fail("Invalid cefr_level.", code);
  return value;
}

function sessionSeed(value: unknown, code?: string): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9._:-]{1,64}$/.test(value)) {
    fail("session_seed must be 1-64 safe characters.", code);
  }
  return value;
}

function boundedText(value: unknown, maximum: number, field: string): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maximum) {
    fail(`${field} must contain 1-${maximum} characters.`);
  }
  return value.trim();
}

function onlyKeys(value: Record<string, unknown>, keys: readonly string[], code = "invalid_request"): void {
  if (!hasExactKeys(value, keys)) fail("Unexpected or missing request field.", code);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => actual.includes(key));
}

function stringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(message: string, code?: string): never {
  throw new GroundedSessionValidationError(message, code);
}
