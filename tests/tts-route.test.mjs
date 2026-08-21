import assert from "node:assert/strict";
import test from "node:test";

import { createTtsPostHandler } from "../app/api/tts/route.ts";
import {
  DYNAMIC_COACH_GENERATION,
  MAX_DYNAMIC_TTS_CHARS,
  TTS_RATE_LIMIT_WINDOW_MS,
} from "../lib/voice/dynamic.ts";
import { HOOK_COACH_SEED, HOOK_COACH_VOICE_SETTINGS } from "../lib/voice/scripts.ts";

function request(handler, scriptId) {
  return handler(
    new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scriptId }),
    }),
  );
}

function rawRequest(handler, body) {
  return handler(
    new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function coachRequest(handler, text, overrides = {}) {
  return rawRequest(handler, {
    source: "coach",
    scenarioId: "coffee-v1",
    coachMode: "normal",
    text,
    ...overrides,
  });
}

test("POST /api/tts validates, generates, and caches coffee-v1", async (t) => {
  let upstreamCalls = 0;
  let environment = {};
  const upstreamBodies = [];
  const handler = createTtsPostHandler({
    cache: new Map(),
    environment: async () => environment,
    fetcher: async (_input, init) => {
      upstreamCalls += 1;
      upstreamBodies.push(JSON.parse(init.body));
      return new Response(new Uint8Array([73, 68, 51]), {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    },
  });

  await t.test("rejects an unknown script before contacting ElevenLabs", async () => {
    environment = {
      ELEVENLABS_API_KEY: "test-key",
      ELEVENLABS_VOICE_ID: "test-voice",
      ELEVENLABS_MODEL_ID: "test-model",
    };
    const response = await request(handler, "unknown-script");
    assert.equal(response.status, 400);
    assert.equal(upstreamCalls, 0);
  });

  await t.test("rejects free text before contacting ElevenLabs", async () => {
    const response = await rawRequest(handler, { text: "say anything" });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Invalid voice request." });
    assert.equal(upstreamCalls, 0);
  });

  await t.test("returns a safe 503 when environment variables are missing", async () => {
    environment = {};
    const response = await request(handler, "coffee-v1");
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "Voice service is unavailable." });
    assert.equal(upstreamCalls, 0);
  });

  await t.test("returns audio/mpeg and reuses the in-memory cache", async () => {
    environment = {
      ELEVENLABS_API_KEY: "test-key",
      ELEVENLABS_VOICE_ID: "test-voice",
      ELEVENLABS_MODEL_ID: "test-model",
    };

    const first = await request(handler, "coffee-v1");
    assert.equal(first.status, 200);
    assert.match(first.headers.get("content-type") ?? "", /^audio\/mpeg\b/i);
    assert.equal(first.headers.get("x-voice-source"), "elevenlabs");
    assert.equal(first.headers.get("x-voice-cache"), "miss");
    assert.equal(first.headers.get("x-voice-id"), "test-voice");
    assert.equal(first.headers.get("x-voice-model"), "test-model");
    assert.deepEqual(new Uint8Array(await first.arrayBuffer()), new Uint8Array([73, 68, 51]));

    const second = await request(handler, "coffee-v1");
    assert.equal(second.status, 200);
    assert.equal(second.headers.get("x-voice-cache"), "hit");
    assert.equal(upstreamCalls, 1);

    environment = {
      ...environment,
      ELEVENLABS_MODEL_ID: "comparison-model",
    };
    const comparison = await request(handler, "coffee-v1");
    assert.equal(comparison.status, 200);
    assert.equal(comparison.headers.get("x-voice-cache"), "miss");
    assert.equal(comparison.headers.get("x-voice-model"), "comparison-model");
    assert.equal(upstreamCalls, 2);
    assert.equal(upstreamBodies[0].model_id, "test-model");
    assert.equal(upstreamBodies[1].model_id, "comparison-model");
    assert.equal(upstreamBodies[0].text, upstreamBodies[1].text);

    environment = {
      ...environment,
      ELEVENLABS_MODEL_ID: "eleven_v3",
    };
    const hook = await request(handler, "hook-coach-v1-v3");
    assert.equal(hook.status, 200);
    assert.equal(hook.headers.get("x-voice-model"), "eleven_v3");
    assert.deepEqual(upstreamBodies[2].voice_settings, HOOK_COACH_VOICE_SETTINGS);
    assert.equal(upstreamBodies[2].seed, HOOK_COACH_SEED);
  });
});

test("POST /api/tts generates dynamic coach text with isolated cache entries", async () => {
  let upstreamCalls = 0;
  let environment = {
    ELEVENLABS_API_KEY: "server-only-test-key",
    ELEVENLABS_VOICE_ID: "current-voice",
    ELEVENLABS_MODEL_ID: "eleven_v3",
  };
  const cache = new Map();
  const upstreamBodies = [];
  const handler = createTtsPostHandler({
    cache,
    environment: async () => environment,
    fetcher: async (_input, init) => {
      upstreamCalls += 1;
      upstreamBodies.push(JSON.parse(init.body));
      return new Response(new Uint8Array([73, 68, 51, upstreamCalls]), {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    },
  });

  const firstText = "[angry] صحح الجملة الأولى بوضوح.";
  const secondText = "[scoffs] اطلب من المتعلم إعادة الكلمة.";
  const first = await coachRequest(handler, firstText, { coachMode: "hook" });
  const firstAudio = new Uint8Array(await first.arrayBuffer());
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("x-voice-source"), "elevenlabs");
  assert.equal(first.headers.get("x-voice-model"), "eleven_v3");
  assert.equal(first.headers.get("x-voice-id"), "current-voice");
  assert.equal(first.headers.get("x-voice-cache"), "miss");

  const repeated = await coachRequest(handler, firstText, { coachMode: "hook" });
  assert.equal(repeated.status, 200);
  assert.equal(repeated.headers.get("x-voice-cache"), "hit");
  assert.deepEqual(new Uint8Array(await repeated.arrayBuffer()), firstAudio);

  const second = await coachRequest(handler, secondText, { coachMode: "strict" });
  const secondAudio = new Uint8Array(await second.arrayBuffer());
  assert.equal(second.status, 200);
  assert.equal(second.headers.get("x-voice-cache"), "miss");
  assert.notDeepEqual(secondAudio, firstAudio);

  environment = { ...environment, ELEVENLABS_MODEL_ID: "comparison-model" };
  const changedModel = await coachRequest(handler, firstText, { coachMode: "hook" });
  assert.equal(changedModel.status, 200);
  assert.equal(changedModel.headers.get("x-voice-cache"), "miss");
  assert.equal(changedModel.headers.get("x-voice-model"), "comparison-model");

  assert.equal(upstreamCalls, 3);
  assert.equal(upstreamBodies[0].text, firstText);
  assert.equal(upstreamBodies[1].text, secondText);
  assert.equal(upstreamBodies[0].model_id, "eleven_v3");
  assert.deepEqual(upstreamBodies[0].voice_settings, DYNAMIC_COACH_GENERATION.voiceSettings);
  assert.equal(upstreamBodies[0].seed, DYNAMIC_COACH_GENERATION.seed);
  assert.equal([...cache.keys()].some((key) => key.includes(firstText)), false);
  assert.equal([...cache.keys()].some((key) => key.includes(secondText)), false);
});

test("POST /api/tts rejects unsafe dynamic coach payloads before ElevenLabs", async () => {
  let upstreamCalls = 0;
  const handler = createTtsPostHandler({
    cache: new Map(),
    environment: async () => ({
      ELEVENLABS_API_KEY: "server-only-test-key",
      ELEVENLABS_VOICE_ID: "current-voice",
      ELEVENLABS_MODEL_ID: "eleven_v3",
    }),
    fetcher: async () => {
      upstreamCalls += 1;
      return new Response(new Uint8Array([73, 68, 51]));
    },
  });

  const cases = [
    coachRequest(handler, "   "),
    coachRequest(handler, "x".repeat(MAX_DYNAMIC_TTS_CHARS + 1)),
    coachRequest(handler, "[clear American English] Say order."),
    coachRequest(handler, "[angry Say it again."),
    coachRequest(handler, "Say it again.", { extra: true }),
    coachRequest(handler, "Say it again.", { modelId: "client-model" }),
    coachRequest(handler, "Say it again.", { voiceId: "client-voice" }),
    coachRequest(handler, "Say it again.", { scenarioId: "unknown" }),
    coachRequest(handler, "Say it again.", { coachMode: "unknown" }),
  ];

  for (const responsePromise of cases) {
    const response = await responsePromise;
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Invalid voice request." });
  }

  const oversized = await coachRequest(handler, "x".repeat(9_000));
  assert.equal(oversized.status, 413);
  assert.deepEqual(await oversized.json(), { error: "Voice request is too large." });
  assert.equal(upstreamCalls, 0);
});

test("POST /api/tts applies a bounded local request rate", async () => {
  let now = 1_000;
  let upstreamCalls = 0;
  const handler = createTtsPostHandler({
    cache: new Map(),
    now: () => now,
    rateLimitRequests: 2,
    environment: async () => ({
      ELEVENLABS_API_KEY: "server-only-test-key",
      ELEVENLABS_VOICE_ID: "current-voice",
      ELEVENLABS_MODEL_ID: "eleven_v3",
    }),
    fetcher: async () => {
      upstreamCalls += 1;
      return new Response(new Uint8Array([73, 68, 51]));
    },
  });

  assert.equal((await request(handler, "coffee-v1")).status, 200);
  assert.equal((await request(handler, "coffee-v1")).status, 200);
  const limited = await request(handler, "coffee-v1");
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("retry-after"), "60");
  assert.equal(upstreamCalls, 1);

  now += TTS_RATE_LIMIT_WINDOW_MS;
  const afterWindow = await request(handler, "coffee-v1");
  assert.equal(afterWindow.status, 200);
  assert.equal(afterWindow.headers.get("x-voice-cache"), "hit");
});

test("POST /api/tts hides provider details and server credentials", async () => {
  const secret = "never-return-this-secret";
  const handler = createTtsPostHandler({
    cache: new Map(),
    environment: async () => ({
      ELEVENLABS_API_KEY: secret,
      ELEVENLABS_VOICE_ID: "current-voice",
      ELEVENLABS_MODEL_ID: "eleven_v3",
    }),
    fetcher: async () => Response.json({ detail: `provider says ${secret}` }, { status: 401 }),
  });

  const response = await coachRequest(handler, "[scoffs] Say order again.");
  const body = await response.text();
  assert.equal(response.status, 502);
  assert.equal(body.includes(secret), false);
  assert.deepEqual(JSON.parse(body), { error: "Voice generation failed." });
});
