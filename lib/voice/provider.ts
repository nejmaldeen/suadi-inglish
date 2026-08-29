import {
  generateElevenLabsSpeech,
  VoiceConfigurationError,
  type ElevenLabsEnvironment,
  type Fetcher,
} from "./elevenlabs.ts";
import type { InternalTestGateEnvironment } from "./internal-test-gate.ts";
import {
  FISH_TTS_DEFAULT_VOICE_ALIAS,
  FishTtsConfigurationError,
  FishTtsRequestError,
  generateFishSpeech,
  resolveFishModel,
  type FishTtsEnvironment,
} from "./fish.ts";

export const TTS_PROVIDERS = ["mock", "elevenlabs", "fish"] as const;
export type TtsProvider = (typeof TTS_PROVIDERS)[number];

/** ElevenLabs stays the production default; Fish is opt-in for EXP-07A. */
export const DEFAULT_TTS_PROVIDER: TtsProvider = "elevenlabs";

/**
 * What `TTS_PROVIDER` resolved to. `"invalid"` means the server names a
 * provider we do not recognise: a typo must never quietly bill a paid
 * provider, so it is a configuration fault rather than a fallback.
 */
export type TtsProviderSelection = TtsProvider | "invalid";

/** Deterministic bytes for `TTS_PROVIDER=mock`: an "ID3" header and nothing more. */
export const MOCK_AUDIO = new Uint8Array([73, 68, 51]);

export type VoiceEnvironment = ElevenLabsEnvironment &
  FishTtsEnvironment &
  // INTERNAL-TEST-GATE-01 reads its server-side flag from the same environment
  // object, rather than growing a second configuration mechanism.
  InternalTestGateEnvironment & {
    TTS_PROVIDER?: string;
  };

/**
 * Absent or empty keeps the historical ElevenLabs default. A recognised name
 * selects that provider. Anything else fails closed — no fetch, no fallback.
 */
export function resolveTtsProvider(environment: VoiceEnvironment = {}): TtsProviderSelection {
  const raw = environment.TTS_PROVIDER?.trim().toLowerCase();
  if (!raw) return DEFAULT_TTS_PROVIDER;
  return (TTS_PROVIDERS as readonly string[]).includes(raw) ? (raw as TtsProvider) : "invalid";
}

/**
 * Voice identity per provider. ElevenLabs keeps reading its env voice id;
 * Fish is pinned to the server-side alias so no client can select a voice.
 */
export function resolveVoiceLabel(provider: TtsProvider, environment: VoiceEnvironment = {}) {
  if (provider === "fish") return FISH_TTS_DEFAULT_VOICE_ALIAS;
  if (provider === "elevenlabs") return environment.ELEVENLABS_VOICE_ID?.trim() || "unset";
  return "mock";
}

export function resolveModelLabel(provider: TtsProvider, environment: VoiceEnvironment = {}) {
  if (provider === "fish") return resolveFishModel(environment);
  if (provider === "elevenlabs") return environment.ELEVENLABS_MODEL_ID?.trim() || "unset";
  return "mock";
}

/**
 * Cache identity. Text, provider, voice and model all participate so switching
 * any one of them cannot serve audio rendered under the previous settings.
 */
export function buildVoiceCacheKey(
  scriptId: string,
  text: string,
  provider: TtsProvider,
  environment: VoiceEnvironment = {},
) {
  return [
    scriptId,
    provider,
    resolveVoiceLabel(provider, environment),
    resolveModelLabel(provider, environment),
    `len:${text.length}`,
    text,
  ].join("|");
}

export type VoiceGenerationFailure = "unconfigured" | "invalid" | "provider";

export class VoiceGenerationError extends Error {
  readonly kind: VoiceGenerationFailure;
  constructor(kind: VoiceGenerationFailure) {
    super("Voice generation failed.");
    this.name = "VoiceGenerationError";
    this.kind = kind;
  }
}

/**
 * Single entry point for `/api/tts`. Each provider stands alone: a failure is
 * reported as-is and never silently retried against another paid provider.
 */
export async function generateSpeech(
  text: string,
  environment: VoiceEnvironment,
  fetcher?: Fetcher,
): Promise<Uint8Array> {
  const provider = resolveTtsProvider(environment);

  // Fail closed before any network work: an unrecognised name is a server
  // misconfiguration, not a licence to pick a provider on the caller's behalf.
  if (provider === "invalid") throw new VoiceGenerationError("unconfigured");

  if (provider === "mock") return MOCK_AUDIO.slice();

  try {
    if (provider === "fish") {
      return await generateFishSpeech(text, environment, fetcher);
    }
    return await generateElevenLabsSpeech(text, environment, fetcher);
  } catch (error) {
    if (error instanceof VoiceConfigurationError || error instanceof FishTtsConfigurationError) {
      throw new VoiceGenerationError("unconfigured");
    }
    if (error instanceof FishTtsRequestError) {
      throw new VoiceGenerationError("invalid");
    }
    throw new VoiceGenerationError("provider");
  }
}
