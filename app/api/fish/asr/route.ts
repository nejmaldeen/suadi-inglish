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

function errorResponse(
  status: number,
  code: string,
  message: string,
  diagnostics?: { upstreamStatus?: number; upstreamCode?: string; upstreamMessage?: string },
) {
  return Response.json(
    { code, error: message, ...diagnostics },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function providerFailure(error: FishProviderError) {
  if (error.status === 400 || error.status === 415 || error.status === 422) {
    return { status: 422, code: "fish_audio_rejected", message: "Fish ASR rejected the audio file." };
  }
  if (error.status === 401 || error.status === 403) {
    return { status: 502, code: "fish_auth_failed", message: "Fish ASR authentication failed." };
  }
  if (error.status === 402) {
    return { status: 503, code: "fish_quota_exceeded", message: "Fish ASR quota is unavailable." };
  }
  if (error.status === 429) {
    return { status: 503, code: "fish_rate_limited", message: "Fish ASR is rate limited." };
  }
  return { status: 502, code: "provider_failed", message: "Fish ASR failed." };
}

type FishAsrHandlerDependencies = {
  environment?: () => Promise<FishEnvironment>;
  fetcher?: FishFetcher;
  logger?: Pick<Console, "warn">;
};

export function createFishAsrPostHandler(dependencies: FishAsrHandlerDependencies = {}) {
  const environment = dependencies.environment ?? readFishEnvironment;
  const logger = dependencies.logger ?? console;

  return async function post(request: Request) {
    const requestedLanguage = request.headers.get("X-Fish-Language-Hint")?.trim().toLowerCase();
    if (requestedLanguage && requestedLanguage !== "ar") {
      return errorResponse(400, "invalid_language_hint", "Unsupported diagnostic language hint.");
    }
    const languageHint = requestedLanguage === "ar" ? "ar" : undefined;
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
        languageHint,
      );
      return Response.json(
        {
          ...transcript,
          languageMode: languageHint ?? "auto",
          serverMs: Math.round(performance.now() - startedAt),
        },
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
        const failure = providerFailure(error);
        const diagnostics = {
          upstreamStatus: error.status,
          ...(error.upstreamCode ? { upstreamCode: error.upstreamCode } : {}),
          ...(error.upstreamMessage ? { upstreamMessage: error.upstreamMessage } : {}),
        };
        logger.warn("[EXP-04A Fish ASR] upstream request rejected", diagnostics);
        return errorResponse(failure.status, failure.code, failure.message, diagnostics);
      }
      return errorResponse(500, "internal_error", "Fish ASR failed.");
    }
  };
}

export const POST = createFishAsrPostHandler();
