export const FISH_TTS_URL = "https://api.fish.audio/v1/tts";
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
  readonly upstreamMessage?: string;
  constructor(status?: number, upstreamMessage?: string) {
    super("Fish TTS request failed.");
    this.name = "FishTtsProviderError";
    this.status = status;
    this.upstreamMessage = upstreamMessage;
  }
}

function safeProviderMessage(value: unknown, apiKey: string) {
  if (typeof value !== "string") return undefined;
  const redacted = value.replaceAll(apiKey, "[redacted]").replace(/[\r\n\t]+/g, " ").trim();
  return redacted ? redacted.slice(0, 180) : undefined;
}

async function providerError(response: Response, apiKey: string) {
  let message: unknown;
  try {
    const payload = (await response.json()) as { message?: unknown; error?: unknown; detail?: unknown };
    message = payload.message ?? payload.error ?? payload.detail;
  } catch {
    // Provider response bodies are intentionally not copied verbatim.
  }
  return new FishTtsProviderError(response.status, safeProviderMessage(message, apiKey));
}

export async function generateFishExpressiveSpeech(
  text: string,
  environment: FishTtsEnvironment,
  fetcher: FishTtsFetcher = fetch,
): Promise<FishTtsAudio> {
  const apiKey = environment.FISH_API_KEY?.trim();
  if (!apiKey) throw new FishTtsConfigurationError();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FISH_TTS_TIMEOUT_MS);
  try {
    const response = await fetcher(FISH_TTS_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "audio/mpeg",
        "Content-Type": "application/json",
        model: FISH_TTS_MODEL,
      },
      body: JSON.stringify({ text, format: "mp3", normalize: true, latency: "normal" }),
    });
    if (!response.ok) throw await providerError(response, apiKey);
    const contentType = response.headers.get("Content-Type")?.split(";", 1)[0].trim() || "audio/mpeg";
    if (!contentType.startsWith("audio/")) throw new FishTtsProviderError(response.status);
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength === 0) throw new FishTtsProviderError(response.status);
    return { bytes, contentType, model: FISH_TTS_MODEL };
  } catch (error) {
    if (error instanceof FishTtsProviderError) throw error;
    throw new FishTtsProviderError();
  } finally {
    clearTimeout(timeout);
  }
}
