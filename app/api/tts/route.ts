import {
  generateElevenLabsSpeech,
  resolveElevenLabsConfig,
  type ElevenLabsEnvironment,
  type Fetcher,
  VoiceConfigurationError,
} from "../../../lib/voice/elevenlabs.ts";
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

function errorResponse(status: number, message: string) {
  return Response.json({ error: message }, { status });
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

    try {
      const voiceEnvironment = await environment();
      const { voiceId, modelId } = resolveElevenLabsConfig(voiceEnvironment);
      const cacheKey = JSON.stringify([
        scriptId,
        voiceId,
        modelId,
        script.generation ?? null,
      ]);
      const cached = cache.get(cacheKey);
      const profile = { voiceId, modelId };

      if (cached) return audioResponse(cached, profile, "hit");

      const audio = await generateElevenLabsSpeech(
        script.text,
        voiceEnvironment,
        dependencies.fetcher,
        script.generation,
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
