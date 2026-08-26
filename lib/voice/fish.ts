/**
 * Fish Audio TTS connector for EXP-07A.
 *
 * Scope guard: this module speaks to the plain `/v1/tts` HTTP endpoint only.
 * It never touches the Fish Agent websocket runtime or a Fish Knowledge Base,
 * and it never accepts a voice/reference id supplied by a browser client.
 */

export const FISH_TTS_URL = "https://api.fish.audio/v1/tts";

/** Default model for EXP-07A. Overridable through `FISH_TTS_MODEL`. */
export const FISH_TTS_DEFAULT_MODEL = "s2.1-pro-free";

/** Server-side alias catalogue. Clients may only name an alias, never an id. */
export const FISH_VOICE_ALIASES = {
  "voice-e": "484c034fdef64ec38fe3f5b7ce5a5543",
} as const;

export const FISH_TTS_DEFAULT_VOICE_ALIAS = "voice-e";
export const FISH_TTS_FORMAT = "mp3";
export const FISH_TTS_LATENCY = "balanced";
export const FISH_TTS_CHUNK_LENGTH = 150;
export const FISH_TTS_TIMEOUT_MS = 20_000;
export const FISH_TTS_MAX_TEXT_LENGTH = 2_000;

export type FishVoiceAlias = keyof typeof FISH_VOICE_ALIASES;

export type FishTtsEnvironment = {
  FISH_API_KEY?: string;
  FISH_TTS_MODEL?: string;
  FISH_TTS_REFERENCE_ID?: string;
};

export type FishTtsFetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export class FishTtsConfigurationError extends Error {
  constructor() {
    super("Fish TTS is not configured.");
    this.name = "FishTtsConfigurationError";
  }
}

export class FishTtsRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FishTtsRequestError";
  }
}

export class FishTtsProviderError extends Error {
  constructor() {
    super("Fish TTS request failed.");
    this.name = "FishTtsProviderError";
  }
}

/** Resolve an alias to a reference id. Unknown aliases are rejected outright. */
export function resolveFishVoiceAlias(alias: string, environment: FishTtsEnvironment = {}) {
  if (!Object.prototype.hasOwnProperty.call(FISH_VOICE_ALIASES, alias)) return null;
  if (alias === FISH_TTS_DEFAULT_VOICE_ALIAS) {
    const override = environment.FISH_TTS_REFERENCE_ID?.trim();
    if (override) return override;
  }
  return FISH_VOICE_ALIASES[alias as FishVoiceAlias];
}

export function resolveFishModel(environment: FishTtsEnvironment = {}) {
  return environment.FISH_TTS_MODEL?.trim() || FISH_TTS_DEFAULT_MODEL;
}

export type FishTtsConfiguration = {
  configured: boolean;
  model: string;
  format: typeof FISH_TTS_FORMAT;
  latency: typeof FISH_TTS_LATENCY;
  chunkLength: typeof FISH_TTS_CHUNK_LENGTH;
  voiceAlias: typeof FISH_TTS_DEFAULT_VOICE_ALIAS;
  endpoint: typeof FISH_TTS_URL;
};

/**
 * Non-secret shape of the connector, safe to render in a diagnostics page.
 * Deliberately reports only whether a key exists — never any part of it.
 */
export function describeFishTtsConfiguration(environment: FishTtsEnvironment = {}): FishTtsConfiguration {
  return {
    configured: Boolean(environment.FISH_API_KEY?.trim()),
    model: resolveFishModel(environment),
    format: FISH_TTS_FORMAT,
    latency: FISH_TTS_LATENCY,
    chunkLength: FISH_TTS_CHUNK_LENGTH,
    voiceAlias: FISH_TTS_DEFAULT_VOICE_ALIAS,
    endpoint: FISH_TTS_URL,
  };
}

export type FishTtsRequestPlan = {
  url: typeof FISH_TTS_URL;
  method: "POST";
  headers: { Authorization: string; Accept: string; "Content-Type": string; model: string };
  body: {
    text: string;
    format: typeof FISH_TTS_FORMAT;
    latency: typeof FISH_TTS_LATENCY;
    chunk_length: typeof FISH_TTS_CHUNK_LENGTH;
    normalize: true;
    reference_id: string;
  };
};

/**
 * Build the exact upstream request without sending it. Splitting the plan from
 * the send lets tests assert the wire shape with no network involved at all.
 */
export function buildFishTtsRequest(
  text: string,
  environment: FishTtsEnvironment,
  voiceAlias: string = FISH_TTS_DEFAULT_VOICE_ALIAS,
): FishTtsRequestPlan {
  const apiKey = environment.FISH_API_KEY?.trim();
  if (!apiKey) throw new FishTtsConfigurationError();

  const trimmed = text.trim();
  if (!trimmed) throw new FishTtsRequestError("Voice text is empty.");
  if (trimmed.length > FISH_TTS_MAX_TEXT_LENGTH) throw new FishTtsRequestError("Voice text is too long.");

  const referenceId = resolveFishVoiceAlias(voiceAlias, environment);
  if (!referenceId) throw new FishTtsRequestError("Unknown voice alias.");

  return {
    url: FISH_TTS_URL,
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "audio/mpeg",
      "Content-Type": "application/json",
      model: resolveFishModel(environment),
    },
    body: {
      text: trimmed,
      format: FISH_TTS_FORMAT,
      latency: FISH_TTS_LATENCY,
      chunk_length: FISH_TTS_CHUNK_LENGTH,
      normalize: true,
      reference_id: referenceId,
    },
  };
}

/** Redacted copy of a plan, safe for diagnostics and logs. */
export function redactFishTtsRequest(plan: FishTtsRequestPlan) {
  return {
    ...plan,
    headers: { ...plan.headers, Authorization: "Bearer [redacted]" },
  };
}

/** True only for an `audio/*` media type, ignoring parameters and casing. */
export function isAudioContentType(header: string | null | undefined) {
  if (!header) return false;
  const mediaType = header.split(";", 1)[0].trim().toLowerCase();
  return mediaType.startsWith("audio/") && mediaType.length > "audio/".length;
}

export async function generateFishSpeech(
  text: string,
  environment: FishTtsEnvironment,
  fetcher: FishTtsFetcher = fetch,
  voiceAlias: string = FISH_TTS_DEFAULT_VOICE_ALIAS,
) {
  const plan = buildFishTtsRequest(text, environment, voiceAlias);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FISH_TTS_TIMEOUT_MS);

  try {
    const response = await fetcher(plan.url, {
      method: plan.method,
      signal: controller.signal,
      headers: plan.headers,
      body: JSON.stringify(plan.body),
    });

    if (!response.ok) throw new FishTtsProviderError();

    // A 200 is not enough. Fish reports some faults as a JSON or text body
    // under a success status, and handing that to an <audio> element would
    // play a rendered error — or leak the provider's message. Only audio/* is
    // accepted, and a missing Content-Type is treated as a refusal.
    if (!isAudioContentType(response.headers.get("Content-Type"))) {
      throw new FishTtsProviderError();
    }

    const audio = new Uint8Array(await response.arrayBuffer());
    if (audio.byteLength === 0) throw new FishTtsProviderError();
    return audio;
  } catch (error) {
    if (error instanceof FishTtsProviderError) throw error;
    throw new FishTtsProviderError();
  } finally {
    clearTimeout(timeout);
  }
}
