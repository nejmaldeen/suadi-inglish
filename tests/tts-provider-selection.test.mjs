import assert from "node:assert/strict";
import test from "node:test";

import {
  buildVoiceCacheKey,
  DEFAULT_TTS_PROVIDER,
  generateSpeech,
  MOCK_AUDIO,
  resolveTtsProvider,
  VoiceGenerationError,
} from "../lib/voice/provider.ts";

const ELEVEN = {
  ELEVENLABS_API_KEY: "eleven-key",
  ELEVENLABS_VOICE_ID: "t9akNmCDhz230CEXOYmn",
  ELEVENLABS_MODEL_ID: "eleven_flash_v2_5",
};
const FISH = { FISH_API_KEY: "server-only-fish-key" };

function recordingFetcher(calls) {
  return async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(new Uint8Array([73, 68, 51]), {
      status: 200,
      headers: { "Content-Type": "audio/mpeg" },
    });
  };
}

test("ElevenLabs is the default only when TTS_PROVIDER is absent or empty", () => {
  assert.equal(DEFAULT_TTS_PROVIDER, "elevenlabs");
  assert.equal(resolveTtsProvider({}), "elevenlabs");
  assert.equal(resolveTtsProvider({ TTS_PROVIDER: "" }), "elevenlabs");
  assert.equal(resolveTtsProvider({ TTS_PROVIDER: "   " }), "elevenlabs");
  assert.equal(resolveTtsProvider({ TTS_PROVIDER: "FISH" }), "fish");
  assert.equal(resolveTtsProvider({ TTS_PROVIDER: " Mock " }), "mock");
});

test("an unrecognised TTS_PROVIDER fails closed instead of falling back", () => {
  // EXP-07A.1: a typo must never quietly select a paid provider.
  for (const value of ["fihs", "openai", "elevenlabs2", "eleven labs", "azure", "-", "0", "null"]) {
    assert.equal(resolveTtsProvider({ TTS_PROVIDER: value }), "invalid", `${value} must not resolve`);
  }
});

test("an unrecognised TTS_PROVIDER makes no outbound call at all", async () => {
  for (const value of ["fihs", "openai", "azure"]) {
    let fetched = false;
    await assert.rejects(
      generateSpeech(
        "hello",
        { ...ELEVEN, ...FISH, TTS_PROVIDER: value },
        async () => {
          fetched = true;
          return new Response(new Uint8Array([1]), { status: 200 });
        },
      ),
      (error) => error instanceof VoiceGenerationError && error.kind === "unconfigured",
      `${value} must fail closed`,
    );
    assert.equal(fetched, false, `${value} must not reach any provider`);
  }
});

test("the default configuration still calls ElevenLabs, untouched by EXP-07A", async () => {
  const calls = [];
  const audio = await generateSpeech("hello", ELEVEN, recordingFetcher(calls));

  assert.deepEqual(audio, new Uint8Array([73, 68, 51]));
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /^https:\/\/api\.elevenlabs\.io\/v1\/text-to-speech\//);
  assert.doesNotMatch(calls[0].url, /fish\.audio/);
  assert.equal(calls[0].init.headers["xi-api-key"], "eleven-key");
  assert.deepEqual(JSON.parse(calls[0].init.body), { text: "hello", model_id: "eleven_flash_v2_5" });
});

test("TTS_PROVIDER=fish routes to Fish with Voice E and s2.1-pro-free", async () => {
  const calls = [];
  await generateSpeech("hello", { ...ELEVEN, ...FISH, TTS_PROVIDER: "fish" }, recordingFetcher(calls));

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.fish.audio/v1/tts");
  assert.doesNotMatch(calls[0].url, /elevenlabs\.io/);
  assert.equal(calls[0].init.headers.model, "s2.1-pro-free");
  assert.equal(JSON.parse(calls[0].init.body).reference_id, "484c034fdef64ec38fe3f5b7ce5a5543");
});

test("TTS_PROVIDER=mock returns fixed bytes without any fetch at all", async () => {
  let fetched = false;
  const audio = await generateSpeech("hello", { TTS_PROVIDER: "mock" }, async () => {
    fetched = true;
    return new Response(new Uint8Array([0]), { status: 200 });
  });

  assert.equal(fetched, false);
  assert.deepEqual(audio, MOCK_AUDIO);
  assert.notEqual(audio, MOCK_AUDIO, "callers receive a copy, not the shared buffer");
});

test("a failing provider never falls back to the other paid provider", async () => {
  const calls = [];
  await assert.rejects(
    generateSpeech("hello", { ...ELEVEN, ...FISH, TTS_PROVIDER: "fish" }, async (url) => {
      calls.push(String(url));
      return new Response("upstream down", { status: 500 });
    }),
    (error) => error instanceof VoiceGenerationError && error.kind === "provider",
  );

  assert.deepEqual(calls, ["https://api.fish.audio/v1/tts"]);

  const elevenCalls = [];
  await assert.rejects(
    generateSpeech("hello", { ...ELEVEN, ...FISH }, async (url) => {
      elevenCalls.push(String(url));
      return new Response("upstream down", { status: 500 });
    }),
    (error) => error instanceof VoiceGenerationError && error.kind === "provider",
  );

  assert.equal(elevenCalls.length, 1);
  assert.doesNotMatch(elevenCalls[0], /fish\.audio/);
});

test("missing credentials are reported as unconfigured, per provider", async () => {
  await assert.rejects(
    generateSpeech("hello", { TTS_PROVIDER: "fish" }, async () => new Response(null, { status: 200 })),
    (error) => error instanceof VoiceGenerationError && error.kind === "unconfigured",
  );

  await assert.rejects(
    generateSpeech("hello", { TTS_PROVIDER: "elevenlabs" }, async () => new Response(null, { status: 200 })),
    (error) => error instanceof VoiceGenerationError && error.kind === "unconfigured",
  );
});

test("empty text is refused for Fish before the request leaves the process", async () => {
  let fetched = false;
  await assert.rejects(
    generateSpeech("   ", { ...FISH, TTS_PROVIDER: "fish" }, async () => {
      fetched = true;
      return new Response(new Uint8Array([1]), { status: 200 });
    }),
    (error) => error instanceof VoiceGenerationError && error.kind === "invalid",
  );
  assert.equal(fetched, false);
});

test("the cache key separates text, provider, voice and model", () => {
  const base = buildVoiceCacheKey("coffee-v1", "hello", "elevenlabs", ELEVEN);

  const otherText = buildVoiceCacheKey("coffee-v1", "hello there", "elevenlabs", ELEVEN);
  const otherProvider = buildVoiceCacheKey("coffee-v1", "hello", "fish", { ...ELEVEN, ...FISH });
  const otherVoice = buildVoiceCacheKey("coffee-v1", "hello", "elevenlabs", {
    ...ELEVEN,
    ELEVENLABS_VOICE_ID: "another-voice",
  });
  const otherModel = buildVoiceCacheKey("coffee-v1", "hello", "elevenlabs", {
    ...ELEVEN,
    ELEVENLABS_MODEL_ID: "eleven_turbo_v2",
  });
  const otherFishModel = buildVoiceCacheKey("coffee-v1", "hello", "fish", {
    ...FISH,
    FISH_TTS_MODEL: "s2.1-pro",
  });
  const fishDefault = buildVoiceCacheKey("coffee-v1", "hello", "fish", FISH);

  const keys = [base, otherText, otherProvider, otherVoice, otherModel, otherFishModel];
  assert.equal(new Set(keys).size, keys.length, "every dimension changes the key");
  assert.equal(base, buildVoiceCacheKey("coffee-v1", "hello", "elevenlabs", { ...ELEVEN }), "stable inputs are stable");
  assert.notEqual(fishDefault, otherFishModel);
  assert.doesNotMatch(keys.join("\n"), /eleven-key|server-only-fish-key/, "no secret enters a cache key");
});
