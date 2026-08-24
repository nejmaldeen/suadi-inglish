import type { FishTtsEnvironment, FishTtsFetcher } from "./tts.ts";
import {
  FISH_AUDITION_MODEL,
  FISH_AUDITION_SCRIPTS,
  FISH_AUDITION_SETTINGS,
  type FishAuditionScriptId,
} from "./audition-contracts.ts";

export const FISH_AUDITION_URL = "https://api.fish.audio/v1/tts";
export type FishAuditionAudio = {
  bytes: ArrayBuffer;
  contentType: string;
  model: typeof FISH_AUDITION_MODEL;
  scriptId: FishAuditionScriptId;
};

const REQUEST_TIMEOUT_MS = 60_000;

export class FishAuditionConfigurationError extends Error {
  constructor() {
    super("Fish audition is not configured.");
    this.name = "FishAuditionConfigurationError";
  }
}

export class FishAuditionProviderError extends Error {
  readonly status?: number;

  constructor(status?: number) {
    super("Fish audition request failed.");
    this.name = "FishAuditionProviderError";
    this.status = status;
  }
}

export function isFishAuditionScriptId(value: unknown): value is FishAuditionScriptId {
  return typeof value === "string" && Object.hasOwn(FISH_AUDITION_SCRIPTS, value);
}

export function isFishReferenceId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{8,128}$/.test(value);
}

export async function generateFishAuditionClip(
  referenceId: string,
  scriptId: FishAuditionScriptId,
  environment: FishTtsEnvironment,
  fetcher: FishTtsFetcher = fetch,
): Promise<FishAuditionAudio> {
  const apiKey = environment.FISH_API_KEY?.trim();
  if (!apiKey) throw new FishAuditionConfigurationError();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetcher(FISH_AUDITION_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "audio/mpeg",
        "Content-Type": "application/json",
        model: FISH_AUDITION_MODEL,
      },
      body: JSON.stringify({
        text: FISH_AUDITION_SCRIPTS[scriptId],
        reference_id: referenceId,
        temperature: FISH_AUDITION_SETTINGS.temperature,
        top_p: FISH_AUDITION_SETTINGS.topP,
        prosody: { speed: FISH_AUDITION_SETTINGS.speed },
        format: "mp3",
        normalize: true,
        latency: "normal",
      }),
    });
    if (!response.ok) throw new FishAuditionProviderError(response.status);

    const contentType = response.headers.get("Content-Type")?.split(";", 1)[0].trim() || "audio/mpeg";
    if (!contentType.startsWith("audio/")) throw new FishAuditionProviderError(response.status);
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength === 0) throw new FishAuditionProviderError(response.status);
    return { bytes, contentType, model: FISH_AUDITION_MODEL, scriptId };
  } catch (error) {
    if (error instanceof FishAuditionProviderError) throw error;
    throw new FishAuditionProviderError();
  } finally {
    clearTimeout(timeout);
  }
}
