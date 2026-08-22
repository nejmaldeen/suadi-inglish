import {
  FishConfigurationError,
  FishNoSpeechError,
  FishProviderError,
  transcribeWithFish,
  type FishEnvironment,
  type FishFetcher,
} from "../../../../lib/fish/adapter.ts";
import {
  ACCEPTED_SPEECH_MIME_TYPES,
  MAX_SPEECH_FILE_BYTES,
} from "../../../../lib/speech/contracts.ts";

async function readFishEnvironment(): Promise<FishEnvironment> {
  try {
    const workers = await import("cloudflare:workers");
    return workers.env as unknown as FishEnvironment;
  } catch {
    return process.env as unknown as FishEnvironment;
  }
}

function errorResponse(status: number, code: string, message: string) {
  return Response.json({ code, error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

type FishAsrHandlerDependencies = {
  environment?: () => Promise<FishEnvironment>;
  fetcher?: FishFetcher;
};

export function createFishAsrPostHandler(dependencies: FishAsrHandlerDependencies = {}) {
  const environment = dependencies.environment ?? readFishEnvironment;

  return async function post(request: Request) {
    const rawContentType = request.headers.get("Content-Type") ?? "";
    const mimeType = rawContentType.split(";", 1)[0].trim().toLowerCase();
    if (!rawContentType) return errorResponse(400, "missing_audio", "An audio file is required.");
    if (!ACCEPTED_SPEECH_MIME_TYPES.has(mimeType)) {
      return errorResponse(415, "invalid_audio", "Unsupported audio format.");
    }

    const declaredSize = Number(request.headers.get("Content-Length"));
    if (Number.isFinite(declaredSize) && declaredSize > MAX_SPEECH_FILE_BYTES) {
      return errorResponse(413, "audio_too_large", "The audio file is too large.");
    }

    let audioBytes: ArrayBuffer;
    try {
      audioBytes = await request.arrayBuffer();
    } catch {
      return errorResponse(400, "invalid_audio", "Invalid speech request.");
    }
    if (audioBytes.byteLength === 0) {
      return errorResponse(422, "no_speech", "No speech was detected.");
    }
    if (audioBytes.byteLength > MAX_SPEECH_FILE_BYTES) {
      return errorResponse(413, "audio_too_large", "The audio file is too large.");
    }

    const requestedName = request.headers.get("X-Audio-Filename")?.trim() || "speech";
    const safeName = requestedName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "speech";
    const audio = new File([audioBytes], safeName, { type: mimeType });
    const startedAt = performance.now();

    try {
      const transcript = await transcribeWithFish(
        audio,
        await environment(),
        dependencies.fetcher,
      );
      return Response.json(
        { ...transcript, serverMs: Math.round(performance.now() - startedAt) },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    } catch (error) {
      if (error instanceof FishConfigurationError) {
        return errorResponse(503, "service_unavailable", "Fish ASR is unavailable.");
      }
      if (error instanceof FishNoSpeechError) {
        return errorResponse(422, "no_speech", "No speech was detected.");
      }
      if (error instanceof FishProviderError) {
        return errorResponse(502, "provider_failed", "Fish ASR failed.");
      }
      return errorResponse(500, "internal_error", "Fish ASR failed.");
    }
  };
}

export const POST = createFishAsrPostHandler();
