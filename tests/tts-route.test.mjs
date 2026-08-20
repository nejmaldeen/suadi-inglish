import assert from "node:assert/strict";
import test from "node:test";

import { createTtsPostHandler } from "../app/api/tts/route.ts";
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
