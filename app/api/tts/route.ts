import type { Fetcher } from "../../../lib/voice/elevenlabs.ts";
import {
  buildVoiceCacheKey,
  generateSpeech,
  resolveTtsProvider,
  VoiceGenerationError,
  type VoiceEnvironment,
} from "../../../lib/voice/provider.ts";
import { getVoiceScript } from "../../../lib/voice/scripts.ts";

const audioCache = new Map<string, Uint8Array>();

async function readVoiceEnvironment(): Promise<VoiceEnvironment> {
  try {
    const workers = await import("cloudflare:workers");
    return workers.env as unknown as VoiceEnvironment;
  } catch {
    return process.env as unknown as VoiceEnvironment;
  }
}

function errorResponse(status: number, message: string) {
  return Response.json({ error: message }, { status });
}

function audioResponse(audio: Uint8Array) {
  const body = audio.slice().buffer;
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "no-store",
    },
  });
}

type TtsHandlerDependencies = {
  cache?: Map<string, Uint8Array>;
  environment?: () => Promise<VoiceEnvironment>;
  fetcher?: Fetcher;
};

export function createTtsPostHandler(dependencies: TtsHandlerDependencies = {}) {
  const cache = dependencies.cache ?? audioCache;
  const environment = dependencies.environment ?? readVoiceEnvironment;

  return async function post(request: Request) {
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse(400, "Invalid voice request.");
    }

    // The request contract is exactly `{ scriptId }`. Any extra key — a voice
    // id, a reference id, a model — is a rejected request, not an ignored one.
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).length !== 1 ||
      typeof (body as { scriptId?: unknown }).scriptId !== "string"
    ) {
      return errorResponse(400, "Invalid voice request.");
    }

    const scriptId = (body as { scriptId: string }).scriptId;
    const script = getVoiceScript(scriptId);
    if (!script) return errorResponse(400, "Unknown voice script.");

    const voiceEnvironment = await environment();
    const provider = resolveTtsProvider(voiceEnvironment);

    // An unrecognised TTS_PROVIDER stops here: no cache read, no upstream call,
    // and no echo of the offending value in the response.
    if (provider === "invalid") return errorResponse(503, "Voice service is unavailable.");

    const cacheKey = buildVoiceCacheKey(scriptId, script, provider, voiceEnvironment);

    const cached = cache.get(cacheKey);
    if (cached) return audioResponse(cached);

    try {
      const audio = await generateSpeech(script, voiceEnvironment, dependencies.fetcher);
      cache.set(cacheKey, audio);
      return audioResponse(audio);
    } catch (error) {
      if (error instanceof VoiceGenerationError && error.kind === "unconfigured") {
        return errorResponse(503, "Voice service is unavailable.");
      }
      if (error instanceof VoiceGenerationError && error.kind === "invalid") {
        return errorResponse(400, "Invalid voice request.");
      }
      return errorResponse(502, "Voice generation failed.");
    }
  };
}

export const POST = createTtsPostHandler();
