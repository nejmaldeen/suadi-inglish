import type { Fetcher } from "../../../lib/voice/elevenlabs.ts";
import {
  GROUNDED_TTS_MODE,
  GroundedTtsError,
  parseGroundedTtsRequestShape,
  resolveGroundedTtsTurn,
  type ItemEligibilityResolver,
} from "../../../lib/voice/grounded.ts";
import {
  buildVoiceCacheKey,
  generateSpeech,
  resolveTtsProvider,
  VoiceGenerationError,
  type VoiceEnvironment,
} from "../../../lib/voice/provider.ts";
import { getVoiceScript } from "../../../lib/voice/scripts.ts";

const audioCache = new Map<string, Uint8Array>();

/** Same ceiling as the grounded session request body (INT-P03). */
const MAX_TTS_REQUEST_BYTES = 65_536;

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

/**
 * `internalTestRender` marks audio produced under the INTERNAL-TEST-GATE-01
 * allowance. It adds a provenance header so an internal render is never
 * mistaken for approved output, and it never appears on a production or legacy
 * response. `Cache-Control: no-store` already applied to every voice response
 * and is kept for both.
 */
function audioResponse(audio: Uint8Array, internalTestRender = false) {
  const body = audio.slice().buffer;
  const headers: Record<string, string> = {
    "Content-Type": "audio/mpeg",
    "Cache-Control": "no-store",
  };
  if (internalTestRender) headers["X-Internal-Test-Render"] = "1";
  return new Response(body, { status: 200, headers });
}

type TtsHandlerDependencies = {
  cache?: Map<string, Uint8Array>;
  environment?: () => Promise<VoiceEnvironment>;
  fetcher?: Fetcher;
  /** Test-only override; production always defaults to the live-tutor gate. */
  itemEligibility?: ItemEligibilityResolver;
};

/**
 * Resolve the environment/provider, check the cache, and generate audio for
 * a piece of server-derived text. Both the legacy `{scriptId}` path and the
 * grounded path funnel through here once their text is established, so an
 * unrecognised `TTS_PROVIDER` fails the same way — before any cache read and
 * before any provider fetch — for either contract.
 */
async function synthesize(
  identity: string,
  text: string,
  cache: Map<string, Uint8Array>,
  voiceEnvironment: VoiceEnvironment,
  fetcher: Fetcher | undefined,
  internalTestRender = false,
) {
  const provider = resolveTtsProvider(voiceEnvironment);

  // An unrecognised TTS_PROVIDER stops here: no cache read, no upstream call,
  // and no echo of the offending value in the response.
  if (provider === "invalid") return errorResponse(503, "Voice service is unavailable.");

  const cacheKey = buildVoiceCacheKey(identity, text, provider, voiceEnvironment);

  const cached = cache.get(cacheKey);
  if (cached) return audioResponse(cached, internalTestRender);

  try {
    const audio = await generateSpeech(text, voiceEnvironment, fetcher);
    cache.set(cacheKey, audio);
    return audioResponse(audio, internalTestRender);
  } catch (error) {
    if (error instanceof VoiceGenerationError && error.kind === "unconfigured") {
      return errorResponse(503, "Voice service is unavailable.");
    }
    if (error instanceof VoiceGenerationError && error.kind === "invalid") {
      return errorResponse(400, "Invalid voice request.");
    }
    return errorResponse(502, "Voice generation failed.");
  }
}

export function createTtsPostHandler(dependencies: TtsHandlerDependencies = {}) {
  const cache = dependencies.cache ?? audioCache;
  const environment = dependencies.environment ?? readVoiceEnvironment;

  return async function post(request: Request) {
    let rawBody: string;
    try {
      rawBody = await request.text();
    } catch {
      return errorResponse(400, "Invalid voice request.");
    }

    if (new TextEncoder().encode(rawBody).byteLength > MAX_TTS_REQUEST_BYTES) {
      return errorResponse(413, "Voice request is too large.");
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return errorResponse(400, "Invalid voice request.");
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return errorResponse(400, "Invalid voice request.");
    }

    const record = body as Record<string, unknown>;
    const keys = Object.keys(record);

    // Legacy contract: exactly `{ scriptId }`. Any extra key — a voice id, a
    // reference id, a model — is a rejected request, not an ignored one.
    if (keys.length === 1 && typeof record.scriptId === "string") {
      const scriptId = record.scriptId;
      const script = getVoiceScript(scriptId);
      if (!script) return errorResponse(400, "Unknown voice script.");
      // Unchanged ordering: the environment is still read only after the
      // script is known to exist, and never marks an internal render.
      return synthesize(scriptId, script, cache, await environment(), dependencies.fetcher);
    }

    // Grounded contract: exactly `{ mode: "grounded-session-turn", session, turn_number }`.
    // No client text of any kind is ever accepted here.
    if (record.mode === GROUNDED_TTS_MODE) {
      // The environment is read here only to supply the server-side
      // internal-test flag to the resolver. It is a local read: no cache is
      // consulted and no provider is contacted until the gate has ruled.
      const voiceEnvironment = await environment();
      let resolved;
      try {
        const shaped = parseGroundedTtsRequestShape(record);
        resolved = resolveGroundedTtsTurn(shaped, {
          itemEligibility: dependencies.itemEligibility,
          internalTestEnvironment: voiceEnvironment,
        });
      } catch (error) {
        if (error instanceof GroundedTtsError && error.kind === "ineligible") {
          return errorResponse(409, "Voice content is not approved for live tutoring.");
        }
        return errorResponse(400, "Invalid voice request.");
      }
      return synthesize(
        resolved.cacheIdentity,
        resolved.text,
        cache,
        voiceEnvironment,
        dependencies.fetcher,
        resolved.internalTestRender,
      );
    }

    return errorResponse(400, "Invalid voice request.");
  };
}

export const POST = createTtsPostHandler();
