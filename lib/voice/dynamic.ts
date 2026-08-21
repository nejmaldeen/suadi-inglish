import {
  COACH_MODES,
  COACH_SCENARIO_IDS,
  type CoachMode,
  type CoachScenarioId,
} from "../coach/contracts.ts";
import { ALLOWED_EXPRESSIVE_TAGS } from "../coach/personas.ts";
import type { ElevenLabsSpeechGeneration } from "./elevenlabs.ts";
import {
  HOOK_COACH_SEED,
  HOOK_COACH_V3_TIMEOUT_MS,
  HOOK_COACH_VOICE_SETTINGS,
} from "./scripts.ts";

export const MAX_DYNAMIC_TTS_CHARS = 1_400;
export const MAX_TTS_REQUEST_BYTES = 8_192;
export const TTS_RATE_LIMIT_REQUESTS = 12;
export const TTS_RATE_LIMIT_WINDOW_MS = 60_000;

export const DYNAMIC_COACH_GENERATION = {
  voiceSettings: HOOK_COACH_VOICE_SETTINGS,
  seed: HOOK_COACH_SEED,
  timeoutMs: HOOK_COACH_V3_TIMEOUT_MS,
} as const satisfies ElevenLabsSpeechGeneration;

export type DynamicCoachTtsRequest = {
  source: "coach";
  scenarioId: CoachScenarioId;
  coachMode: CoachMode;
  text: string;
};

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: UnknownRecord, expected: readonly string[]) {
  const keys = Object.keys(value);
  return keys.length === expected.length && expected.every((key) => keys.includes(key));
}

function isOneOf<const T extends readonly string[]>(value: unknown, options: T): value is T[number] {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

function containsOnlyApprovedTags(text: string) {
  const tags = text.match(/\[[^\]\r\n]*\]/g) ?? [];
  const withoutTags = text.replace(/\[[^\]\r\n]*\]/g, "");

  if (withoutTags.includes("[") || withoutTags.includes("]")) return false;
  if (!withoutTags.trim()) return false;

  return tags.every((tag) =>
    (ALLOWED_EXPRESSIVE_TAGS as readonly string[]).includes(tag),
  );
}

export function parseDynamicCoachTtsRequest(value: unknown): DynamicCoachTtsRequest | null {
  if (!isRecord(value) || !hasExactKeys(
    value,
    ["source", "scenarioId", "coachMode", "text"],
  )) {
    return null;
  }
  if (value.source !== "coach" ||
    !isOneOf(value.scenarioId, COACH_SCENARIO_IDS) ||
    !isOneOf(value.coachMode, COACH_MODES) ||
    typeof value.text !== "string" ||
    value.text.length > MAX_DYNAMIC_TTS_CHARS ||
    !value.text.trim() ||
    !containsOnlyApprovedTags(value.text)) {
    return null;
  }

  return {
    source: "coach",
    scenarioId: value.scenarioId,
    coachMode: value.coachMode,
    text: value.text,
  };
}
