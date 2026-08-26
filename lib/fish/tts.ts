/**
 * Legacy EXP-04B expressive-TTS connector.
 *
 * INT-P01: this module no longer speaks HTTP itself. It keeps its own wire
 * shape (the `s2.1-pro` production model, a 60s budget, no reference id) and
 * its own error vocabulary, but the request, the timeout and the response
 * validation are delegated to the canonical transport in `lib/voice/fish.ts`.
 * That leaves exactly one copy of "is this response actually audio?" in the
 * codebase, so hardening it hardens every Fish route at once.
 */
import { FISH_TTS_URL, FishTtsTransportError, postFishTtsAudio } from "../voice/fish.ts";

export { FISH_TTS_URL };
export const FISH_TTS_MODEL = "s2.1-pro";

const FISH_TTS_TIMEOUT_MS = 60_000;

export type FishTtsEnvironment = { FISH_API_KEY?: string };
export type FishTtsFetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
export type FishTtsAudio = { bytes: ArrayBuffer; contentType: string; model: typeof FISH_TTS_MODEL };

export class FishTtsConfigurationError extends Error {
  constructor() { super("Fish TTS is not configured."); this.name = "FishTtsConfigurationError"; }
}

export class FishTtsProviderError extends Error {
  readonly status?: number;
  constructor(status?: number) {
    super("Fish TTS request failed.");
    this.name = "FishTtsProviderError";
    this.status = status;
  }
}

export async function generateFishExpressiveSpeech(
  text: string,
  environment: FishTtsEnvironment,
  fetcher: FishTtsFetcher = fetch,
): Promise<FishTtsAudio> {
  const apiKey = environment.FISH_API_KEY?.trim();
  if (!apiKey) throw new FishTtsConfigurationError();

  try {
    const { bytes, contentType } = await postFishTtsAudio({
      apiKey,
      model: FISH_TTS_MODEL,
      body: { text, format: "mp3", normalize: true, latency: "normal" },
      timeoutMs: FISH_TTS_TIMEOUT_MS,
      fetcher,
    });
    return { bytes, contentType, model: FISH_TTS_MODEL };
  } catch (error) {
    // Only the upstream status crosses this boundary. The provider's body is
    // never read, so it cannot be echoed to a caller or written to a log.
    throw new FishTtsProviderError(error instanceof FishTtsTransportError ? error.status : undefined);
  }
}
