/**
 * Legacy EXP-05 voice-audition connector.
 *
 * INT-P01: like `./tts.ts`, this keeps its own wire shape — an operator-typed
 * reference id plus the audition prosody settings — but delegates the request,
 * the timeout and the audio-response validation to the canonical transport in
 * `lib/voice/fish.ts`.
 */
import { FISH_TTS_URL, FishTtsTransportError, postFishTtsAudio } from "../voice/fish.ts";
import type { FishTtsEnvironment, FishTtsFetcher } from "./tts.ts";
import {
  FISH_AUDITION_MODEL,
  FISH_AUDITION_SCRIPTS,
  FISH_AUDITION_SETTINGS,
  type FishAuditionScriptId,
} from "./audition-contracts.ts";

export const FISH_AUDITION_URL = FISH_TTS_URL;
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

  try {
    const { bytes, contentType } = await postFishTtsAudio({
      apiKey,
      model: FISH_AUDITION_MODEL,
      body: {
        text: FISH_AUDITION_SCRIPTS[scriptId],
        reference_id: referenceId,
        temperature: FISH_AUDITION_SETTINGS.temperature,
        top_p: FISH_AUDITION_SETTINGS.topP,
        prosody: { speed: FISH_AUDITION_SETTINGS.speed },
        format: "mp3",
        normalize: true,
        latency: "normal",
      },
      timeoutMs: REQUEST_TIMEOUT_MS,
      fetcher,
    });
    return { bytes, contentType, model: FISH_AUDITION_MODEL, scriptId };
  } catch (error) {
    throw new FishAuditionProviderError(
      error instanceof FishTtsTransportError ? error.status : undefined,
    );
  }
}
