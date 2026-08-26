import {
  isCefrLevel,
  isModuleId,
  type CefrLevel,
  type ModuleId,
} from "../knowledge/contracts.ts";

export const KNOWLEDGE_GROUNDED_MODE = "knowledge-grounded-v1" as const;
export const GROUNDED_COACH_PROVIDER = "deterministic-local-mock" as const;
export const MAX_GROUNDED_TRANSCRIPT_LENGTH = 600;
export const MAX_GROUNDED_HISTORY_TURNS = 6;
export const MAX_GROUNDED_HISTORY_TEXT_LENGTH = 400;
export const MAX_GROUNDED_TURN_NUMBER = 20;

const REQUEST_KEYS = new Set([
  "mode",
  "module_id",
  "cefr_level",
  "session_seed",
  "learner_transcript",
  "conversation_history",
  "turn_number",
  "session_state",
]);

export type GroundedConversationRole = "learner" | "coach";
export type GroundedSessionInputState = "active" | "complete";
export type GroundedSessionState = "active" | "completed";

export interface GroundedConversationTurn {
  role: GroundedConversationRole;
  text: string;
}

export interface KnowledgeGroundedCoachRequest {
  mode: typeof KNOWLEDGE_GROUNDED_MODE;
  module_id: ModuleId;
  cefr_level: CefrLevel;
  session_seed: string;
  learner_transcript: string;
  conversation_history: GroundedConversationTurn[];
  turn_number: number;
  session_state: GroundedSessionInputState;
}

export interface GroundedCoachCorrection {
  original_text: string;
  corrected_text: string;
  explanation_ar: string;
  evidence_item_id: string;
  meaning_preserved: true;
}

export interface GroundedCoachResponse {
  coach_text: string;
  tts_text: string;
  follow_up_question: string | null;
  correction: GroundedCoachCorrection | null;
  used_target_item_ids: string[];
  used_supporting_review_item_ids: string[];
  source_ids: string[];
  turn_number: number;
  session_state: GroundedSessionState;
  grounding_id: string;
  provider: typeof GROUNDED_COACH_PROVIDER;
  validation_warnings: string[];
}

export class GroundedCoachValidationError extends Error {
  readonly code = "invalid_request";

  constructor(message: string) {
    super(message);
    this.name = "GroundedCoachValidationError";
  }
}

export function hasGroundedModeField(value: unknown): boolean {
  return isRecord(value) && Object.prototype.hasOwnProperty.call(value, "mode");
}

export function parseKnowledgeGroundedCoachRequest(value: unknown): KnowledgeGroundedCoachRequest {
  if (!isRecord(value)) fail("The grounded coach request must be an object.");
  for (const key of Object.keys(value)) {
    if (!REQUEST_KEYS.has(key)) fail(`Unexpected request field: ${key}.`);
  }
  if (value.mode !== KNOWLEDGE_GROUNDED_MODE) fail("Unsupported grounded coach mode.");
  if (typeof value.module_id !== "string" || !isModuleId(value.module_id)) fail("Invalid module_id.");
  if (typeof value.cefr_level !== "string" || !isCefrLevel(value.cefr_level)) fail("Invalid cefr_level.");
  if (typeof value.session_seed !== "string" || !/^[A-Za-z0-9._:-]{1,64}$/.test(value.session_seed)) {
    fail("session_seed must be 1-64 safe characters.");
  }
  const learnerTranscript = boundedText(
    value.learner_transcript,
    "learner_transcript",
    MAX_GROUNDED_TRANSCRIPT_LENGTH,
  );
  if (!Number.isInteger(value.turn_number) || Number(value.turn_number) < 1 ||
    Number(value.turn_number) > MAX_GROUNDED_TURN_NUMBER) {
    fail(`turn_number must be an integer from 1 to ${MAX_GROUNDED_TURN_NUMBER}.`);
  }
  const sessionState = value.session_state ?? "active";
  if (sessionState !== "active" && sessionState !== "complete") fail("Invalid session_state.");
  const historyValue = value.conversation_history ?? [];
  if (!Array.isArray(historyValue) || historyValue.length > MAX_GROUNDED_HISTORY_TURNS) {
    fail(`conversation_history may contain at most ${MAX_GROUNDED_HISTORY_TURNS} turns.`);
  }
  const conversationHistory = historyValue.map((turn, index) => {
    if (!isRecord(turn) || Object.keys(turn).some((key) => key !== "role" && key !== "text")) {
      fail(`Invalid conversation_history item at index ${index}.`);
    }
    if (turn.role !== "learner" && turn.role !== "coach") fail(`Invalid history role at index ${index}.`);
    return {
      role: turn.role as GroundedConversationRole,
      text: boundedText(turn.text, `conversation_history[${index}].text`, MAX_GROUNDED_HISTORY_TEXT_LENGTH),
    };
  });

  return {
    mode: KNOWLEDGE_GROUNDED_MODE,
    module_id: value.module_id,
    cefr_level: value.cefr_level,
    session_seed: value.session_seed,
    learner_transcript: learnerTranscript,
    conversation_history: conversationHistory,
    turn_number: Number(value.turn_number),
    session_state: sessionState,
  };
}

function boundedText(value: unknown, field: string, maximum: number): string {
  if (typeof value !== "string") fail(`${field} must be text.`);
  const text = value.trim();
  if (!text || text.length > maximum) fail(`${field} must contain 1-${maximum} characters.`);
  return text;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(message: string): never {
  throw new GroundedCoachValidationError(message);
}
