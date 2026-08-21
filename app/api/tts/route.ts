import {
  generateElevenLabsSpeech,
  resolveElevenLabsConfig,
  type ElevenLabsEnvironment,
  type Fetcher,
  VoiceConfigurationError,
} from "../../../lib/voice/elevenlabs.ts";
import {
  DYNAMIC_COACH_GENERATION,
  MAX_TTS_REQUEST_BYTES,
  TTS_RATE_LIMIT_REQUESTS,
  TTS_RATE_LIMIT_WINDOW_MS,
  parseDynamicCoachTtsRequest,
} from "../../../lib/voice/dynamic.ts";
import { getVoiceScript } from "../../../lib/voice/scripts.ts";

const audioCache = new Map<string, Uint8Array>();

async function readVoiceEnvironment(): Promise<ElevenLabsEnvironment> {
  try {
    const workers = await import("cloudflare:workers");
    return workers.env as unknown as ElevenLabsEnvironment;
  } catch {
    return process.env as unknown as ElevenLabsEnvironment;
  }
}

function errorResponse(status: number, message: string, headers?: HeadersInit) {
  return Response.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

function audioResponse(
  audio: Uint8Array,
  profile: { voiceId: string; modelId: string },
  cacheStatus: "hit" | "miss",
) {
  const body = audio.slice().buffer;
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "no-store",
      "X-Voice-Source": "elevenlabs",
      "X-Voice-Cache": cacheStatus,
      "X-Voice-Id": profile.voiceId,
      "X-Voice-Model": profile.modelId,
    },
  });
}

type TtsHandlerDependencies = {
  cache?: Map<string, Uint8Array>;
  environment?: () => Promise<ElevenLabsEnvironment>;
  fetcher?: Fetcher;
  now?: () => number;
  rateLimitRequests?: number;
};

type RateLimitState = { windowStartedAt: number; requests: number };

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function readRequestBody(request: Request) {
  const declaredLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_TTS_REQUEST_BYTES) {
    return { tooLarge: true, value: null } as const;
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_TTS_REQUEST_BYTES) {
    return { tooLarge: true, value: null } as const;
  }

  try {
    return { tooLarge: false, value: JSON.parse(raw) as unknown } as const;
  } catch {
    return { tooLarge: false, value: null } as const;
  }
}

function consumeRateLimit(state: RateLimitState, now: number, limit: number) {
  if (now - state.windowStartedAt >= TTS_RATE_LIMIT_WINDOW_MS) {
    state.windowStartedAt = now;
    state.requests = 0;
  }
  if (state.requests >= limit) return false;
  state.requests += 1;
  return true;
}

export function createTtsPostHandler(dependencies: TtsHandlerDependencies = {}) {
  const cache = dependencies.cache ?? audioCache;
  const environment = dependencies.environment ?? readVoiceEnvironment;
  const rateLimitState: RateLimitState = { windowStartedAt: 0, requests: 0 };
  const now = dependencies.now ?? Date.now;
  const rateLimitRequests = dependencies.rateLimitRequests ?? TTS_RATE_LIMIT_REQUESTS;

  return async function post(request: Request) {
    let parsedBody: Awaited<ReturnType<typeof readRequestBody>>;

    try {
      parsedBody = await readRequestBody(request);
    } catch {
      return errorResponse(400, "Invalid voice request.");
    }
    if (parsedBody.tooLarge) {
      return errorResponse(413, "Voice request is too large.");
    }
    if (!consumeRateLimit(rateLimitState, now(), rateLimitRequests)) {
      return errorResponse(429, "Too many voice requests.", {
        "Retry-After": String(Math.ceil(TTS_RATE_LIMIT_WINDOW_MS / 1_000)),
      });
    }

    const body = parsedBody.value;
    const isLegacyRequest = Boolean(
      body &&
      typeof body === "object" &&
      !Array.isArray(body) &&
      Object.keys(body).length === 1 &&
      typeof (body as { scriptId?: unknown }).scriptId === "string",
    );
    const dynamicRequest = parseDynamicCoachTtsRequest(body);

    if (!isLegacyRequest && !dynamicRequest) {
      return errorResponse(400, "Invalid voice request.");
    }

    const scriptId = isLegacyRequest ? (body as { scriptId: string }).scriptId : null;
    const script = scriptId ? getVoiceScript(scriptId) : null;
    if (scriptId && !script) return errorResponse(400, "Unknown voice script.");

    const text = dynamicRequest?.text ?? script?.text;
    const generation = dynamicRequest ? DYNAMIC_COACH_GENERATION : script?.generation;
    if (!text) return errorResponse(400, "Invalid voice request.");

    try {
      const voiceEnvironment = await environment();
      const { voiceId, modelId } = resolveElevenLabsConfig(voiceEnvironment);
      const textDigest = await sha256(text);
      const cacheKey = JSON.stringify([
        dynamicRequest ? "coach" : "script",
        dynamicRequest?.scenarioId ?? scriptId,
        dynamicRequest?.coachMode ?? null,
        textDigest,
        voiceId,
        modelId,
        generation ?? null,
      ]);
      const cached = cache.get(cacheKey);
      const profile = { voiceId, modelId };

      if (cached) return audioResponse(cached, profile, "hit");

      const audio = await generateElevenLabsSpeech(
        text,
        voiceEnvironment,
        dependencies.fetcher,
        generation,
      );
      cache.set(cacheKey, audio);
      return audioResponse(audio, profile, "miss");
    } catch (error) {
      if (error instanceof VoiceConfigurationError) {
        return errorResponse(503, "Voice service is unavailable.");
      }
      return errorResponse(502, "Voice generation failed.");
    }
  };
}

export const POST = createTtsPostHandler();
