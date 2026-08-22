import { DEFAULT_GEMINI_MODEL } from "../coach/gemini.ts";
import type { CoachEnvironment, CoachFetcher } from "../coach/openai.ts";
import {
  SESSION_SUMMARY_JSON_SCHEMA,
  SessionSummaryValidationError,
  parseSessionSummaryResult,
  type SessionSummary,
  type SessionSummaryRequest,
} from "./contracts.ts";
import { buildSessionSummaryInput, buildSessionSummaryInstructions } from "./prompt.ts";

const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
export const SESSION_SUMMARY_TIMEOUT_MS = 25_000;

export type SessionSummaryEnvironment = Pick<CoachEnvironment, "GEMINI_API_KEY" | "GEMINI_MODEL">;
export type SessionSummaryFetcher = CoachFetcher;

export class SessionSummaryConfigurationError extends Error {
  constructor() {
    super("Session summary service is unavailable.");
    this.name = "SessionSummaryConfigurationError";
  }
}

export class SessionSummaryProviderError extends Error {
  readonly status?: number;

  constructor(status?: number) {
    super("Session summary provider failed.");
    this.name = "SessionSummaryProviderError";
    this.status = status;
  }
}

export class SessionSummaryTimeoutError extends Error {
  constructor() {
    super("Session summary provider timed out.");
    this.name = "SessionSummaryTimeoutError";
  }
}

function getGeminiOutputText(payload: unknown) {
  if (typeof payload !== "object" || payload === null) return undefined;
  const record = payload as { output_text?: unknown; status?: unknown; steps?: unknown };
  if (record.status !== undefined && record.status !== "completed") return undefined;
  if (typeof record.output_text === "string") return record.output_text;
  if (!Array.isArray(record.steps)) return undefined;

  for (let index = record.steps.length - 1; index >= 0; index -= 1) {
    const step = record.steps[index];
    if (typeof step !== "object" || step === null) continue;
    const candidate = step as { type?: unknown; content?: unknown };
    if (candidate.type !== "model_output" || !Array.isArray(candidate.content)) continue;
    const text = candidate.content.flatMap((part) => {
      if (typeof part !== "object" || part === null) return [];
      const content = part as { type?: unknown; text?: unknown };
      return content.type === "text" && typeof content.text === "string" ? [content.text] : [];
    }).join("");
    if (text) return text;
  }
  return undefined;
}

function parseGeminiResult(outputText: string, request: SessionSummaryRequest): SessionSummary {
  let parsed: unknown;
  try {
    parsed = JSON.parse(outputText);
  } catch {
    throw new SessionSummaryProviderError();
  }

  try {
    return parseSessionSummaryResult(parsed, request);
  } catch (error) {
    if (error instanceof SessionSummaryValidationError) throw new SessionSummaryProviderError();
    throw error;
  }
}

export async function generateSessionSummaryWithGemini(
  request: SessionSummaryRequest,
  environment: SessionSummaryEnvironment,
  fetcher: SessionSummaryFetcher = fetch,
): Promise<SessionSummary> {
  const apiKey = environment.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new SessionSummaryConfigurationError();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SESSION_SUMMARY_TIMEOUT_MS);

  try {
    const response = await fetcher(GEMINI_INTERACTIONS_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model: environment.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
        input: buildSessionSummaryInput(request),
        system_instruction: buildSessionSummaryInstructions(),
        store: false,
        generation_config: {
          max_output_tokens: 2_000,
          thinking_level: "minimal",
          thinking_summaries: "none",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: SESSION_SUMMARY_JSON_SCHEMA,
        },
      }),
    });
    if (!response.ok) throw new SessionSummaryProviderError(response.status);

    const outputText = getGeminiOutputText(await response.json());
    if (!outputText) throw new SessionSummaryProviderError();
    return parseGeminiResult(outputText, request);
  } catch (error) {
    if (error instanceof SessionSummaryConfigurationError ||
      error instanceof SessionSummaryProviderError ||
      error instanceof SessionSummaryTimeoutError) {
      throw error;
    }
    if (controller.signal.aborted ||
      (typeof error === "object" && error !== null && "name" in error && error.name === "AbortError")) {
      throw new SessionSummaryTimeoutError();
    }
    throw new SessionSummaryProviderError();
  } finally {
    clearTimeout(timeout);
  }
}
