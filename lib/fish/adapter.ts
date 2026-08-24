export const FISH_AGENT_SESSIONS_URL = "https://api.fish.audio/v1/agent/sessions";
export const FISH_ASR_URL = "https://api.fish.audio/v1/asr";

const FISH_REQUEST_TIMEOUT_MS = 30_000;

export type FishEnvironment = {
  FISH_API_KEY?: string;
  FISH_AGENT_ID?: string;
};

export type FishFetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export type FishSessionToken = {
  transport: "livekit";
  session_id: string;
  expires_at: string;
  max_duration_seconds: number;
  livekit_url: string;
  token: string;
};

export type FishAsrTranscript = {
  text: string;
  duration?: number;
};

export type FishLanguageHint = "ar";

export class FishConfigurationError extends Error {
  constructor() {
    super("Fish Audio is not configured.");
    this.name = "FishConfigurationError";
  }
}

export class FishProviderError extends Error {
  readonly status?: number;
  readonly upstreamCode?: string;
  readonly upstreamMessage?: string;

  constructor(status?: number, upstreamCode?: string, upstreamMessage?: string) {
    super("Fish Audio request failed.");
    this.name = "FishProviderError";
    this.status = status;
    this.upstreamCode = upstreamCode;
    this.upstreamMessage = upstreamMessage;
  }
}

export class FishNoSpeechError extends Error {
  constructor() {
    super("No speech was detected.");
    this.name = "FishNoSpeechError";
  }
}

function fishApiKey(environment: FishEnvironment) {
  const apiKey = environment.FISH_API_KEY?.trim();
  if (!apiKey) throw new FishConfigurationError();
  return apiKey;
}

function fishAgentConfiguration(environment: FishEnvironment) {
  const apiKey = fishApiKey(environment);
  const agentId = environment.FISH_AGENT_ID?.trim();
  if (!agentId) throw new FishConfigurationError();
  return { apiKey, agentId };
}

function isFishSessionToken(value: unknown): value is FishSessionToken {
  if (!value || typeof value !== "object") return false;
  const token = value as Partial<FishSessionToken>;
  return (
    token.transport === "livekit" &&
    typeof token.session_id === "string" &&
    typeof token.expires_at === "string" &&
    typeof token.max_duration_seconds === "number" &&
    typeof token.livekit_url === "string" &&
    typeof token.token === "string"
  );
}

function safeProviderText(value: unknown, apiKey: string, maximumLength: number) {
  if (typeof value !== "string") return undefined;
  const redacted = value.replaceAll(apiKey, "[redacted]").replace(/[\r\n\t]+/g, " ").trim();
  return redacted ? redacted.slice(0, maximumLength) : undefined;
}

async function fishProviderError(response: Response, apiKey: string) {
  let code: unknown;
  let message: unknown;
  try {
    const body = (await response.json()) as {
      code?: unknown;
      error?: unknown;
      message?: unknown;
      detail?: unknown;
    };
    code = body.code;
    message = body.message ?? body.error;
    if (Array.isArray(body.detail)) {
      const first = body.detail[0] as { type?: unknown; msg?: unknown } | undefined;
      code ??= first?.type;
      message ??= first?.msg;
    } else {
      message ??= body.detail;
    }
  } catch {
    // A non-JSON provider response is intentionally not copied to the client.
  }

  return new FishProviderError(
    response.status,
    safeProviderText(code, apiKey, 64),
    safeProviderText(message, apiKey, 180),
  );
}

async function withFishTimeout<T>(request: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FISH_REQUEST_TIMEOUT_MS);
  try {
    return await request(controller.signal);
  } catch (error) {
    if (error instanceof FishProviderError || error instanceof FishNoSpeechError) throw error;
    throw new FishProviderError();
  } finally {
    clearTimeout(timeout);
  }
}

export async function createFishAgentSession(
  environment: FishEnvironment,
  fetcher: FishFetcher = fetch,
): Promise<FishSessionToken> {
  const { apiKey, agentId } = fishAgentConfiguration(environment);

  return withFishTimeout(async (signal) => {
    const response = await fetcher(FISH_AGENT_SESSIONS_URL, {
      method: "POST",
      signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ agent_id: agentId }),
    });
    if (!response.ok) throw await fishProviderError(response, apiKey);

    const payload: unknown = await response.json();
    if (!isFishSessionToken(payload)) throw new FishProviderError(response.status);
    return payload;
  });
}

export async function transcribeWithFish(
  audio: File,
  environment: FishEnvironment,
  fetcher: FishFetcher = fetch,
  languageHint?: FishLanguageHint,
): Promise<FishAsrTranscript> {
  const apiKey = fishApiKey(environment);
  const formData = new FormData();
  formData.append("audio", audio, audio.name || "speech.webm");
  formData.append("ignore_timestamps", "true");
  if (languageHint) formData.append("language", languageHint);

  return withFishTimeout(async (signal) => {
    const response = await fetcher(FISH_ASR_URL, {
      method: "POST",
      signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      body: formData,
    });
    if (!response.ok) throw await fishProviderError(response, apiKey);

    const payload = (await response.json()) as { text?: unknown; duration?: unknown };
    const text = typeof payload.text === "string" ? payload.text.trim() : "";
    if (!text) throw new FishNoSpeechError();
    return {
      text,
      ...(typeof payload.duration === "number" ? { duration: payload.duration } : {}),
    };
  });
}
