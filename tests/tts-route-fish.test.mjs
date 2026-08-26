import assert from "node:assert/strict";
import test from "node:test";

import { createTtsPostHandler } from "../app/api/tts/route.ts";
import { VOICE_SCRIPTS } from "../lib/voice/scripts.ts";

const ELEVEN = {
  ELEVENLABS_API_KEY: "eleven-key",
  ELEVENLABS_VOICE_ID: "t9akNmCDhz230CEXOYmn",
  ELEVENLABS_MODEL_ID: "eleven_flash_v2_5",
};
const FISH = { FISH_API_KEY: "server-only-fish-key" };

function post(handler, body) {
  return handler(
    new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function harness(environment) {
  const calls = [];
  const handler = createTtsPostHandler({
    cache: new Map(),
    environment: async () => environment,
    fetcher: async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(new Uint8Array([73, 68, 51]), {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    },
  });
  return { calls, handler };
}

test("the default route contract still resolves through ElevenLabs", async () => {
  const { calls, handler } = harness(ELEVEN);
  const response = await post(handler, { scriptId: "coffee-v1" });

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^audio\/mpeg\b/i);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /api\.elevenlabs\.io/);
});

test("TTS_PROVIDER=fish switches the route to Fish with the server-held Voice E", async () => {
  const { calls, handler } = harness({ ...ELEVEN, ...FISH, TTS_PROVIDER: "fish" });
  const response = await post(handler, { scriptId: "coffee-v1" });

  assert.equal(response.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.fish.audio/v1/tts");
  assert.equal(calls[0].init.headers.model, "s2.1-pro-free");

  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.reference_id, "484c034fdef64ec38fe3f5b7ce5a5543");
  assert.equal(sent.text, VOICE_SCRIPTS["coffee-v1"]);
  assert.equal(sent.format, "mp3");
  assert.equal(sent.latency, "balanced");
  assert.equal(sent.chunk_length, 150);
});

test("the client cannot choose a voice, reference id, model or provider", async () => {
  const injections = [
    { scriptId: "coffee-v1", reference_id: "attacker-voice-id" },
    { scriptId: "coffee-v1", voiceId: "attacker-voice-id" },
    { scriptId: "coffee-v1", model: "s2.1-pro" },
    { scriptId: "coffee-v1", TTS_PROVIDER: "fish" },
    { scriptId: "coffee-v1", FISH_TTS_REFERENCE_ID: "attacker-voice-id" },
  ];

  for (const body of injections) {
    const { calls, handler } = harness({ ...ELEVEN, ...FISH, TTS_PROVIDER: "fish" });
    const response = await post(handler, body);

    assert.equal(response.status, 400, `rejected: ${JSON.stringify(body)}`);
    assert.deepEqual(await response.json(), { error: "Invalid voice request." });
    assert.equal(calls.length, 0, "no upstream request is made for a rejected body");
  }
});

test("an unknown script never reaches Fish", async () => {
  const { calls, handler } = harness({ ...FISH, TTS_PROVIDER: "fish" });
  const response = await post(handler, { scriptId: "not-a-script" });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Unknown voice script." });
  assert.equal(calls.length, 0);
});

test("Fish without a key returns the same safe 503 as ElevenLabs", async () => {
  const { calls, handler } = harness({ TTS_PROVIDER: "fish" });
  const response = await post(handler, { scriptId: "coffee-v1" });

  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "Voice service is unavailable." });
  assert.equal(calls.length, 0);
});

test("an unrecognised TTS_PROVIDER returns 503 with zero outbound calls", async () => {
  // EXP-07A.1: a typo in server configuration must not bill a paid provider.
  for (const value of ["fihs", "openai", "azure", "eleven labs"]) {
    const { calls, handler } = harness({ ...ELEVEN, ...FISH, TTS_PROVIDER: value });
    const response = await post(handler, { scriptId: "coffee-v1" });

    assert.equal(response.status, 503, `${value} must fail closed`);

    const payload = await response.json();
    assert.deepEqual(payload, { error: "Voice service is unavailable." });
    assert.doesNotMatch(JSON.stringify(payload), new RegExp(value), "the bad value is never echoed");
    assert.doesNotMatch(JSON.stringify(payload), /eleven-key|server-only-fish-key/);
    assert.equal(calls.length, 0, `${value} must not reach any provider`);
  }
});

test("a 200 carrying JSON is never handed back to the caller as audio", async () => {
  const handler = createTtsPostHandler({
    cache: new Map(),
    environment: async () => ({ ...ELEVEN, ...FISH, TTS_PROVIDER: "fish" }),
    fetcher: async () =>
      new Response(JSON.stringify({ error: "quota exceeded for server-only-fish-key" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
  });

  const response = await post(handler, { scriptId: "coffee-v1" });

  assert.equal(response.status, 502);
  const payload = await response.json();
  assert.deepEqual(payload, { error: "Voice generation failed." });
  assert.doesNotMatch(JSON.stringify(payload), /server-only-fish-key|quota/);
});

test("a Fish upstream failure is a 502 that leaks neither key nor upstream body", async () => {
  const handler = createTtsPostHandler({
    cache: new Map(),
    environment: async () => ({ ...ELEVEN, ...FISH, TTS_PROVIDER: "fish" }),
    fetcher: async () => new Response("fish said server-only-fish-key is over quota", { status: 402 }),
  });

  const response = await post(handler, { scriptId: "coffee-v1" });
  assert.equal(response.status, 502);

  const payload = await response.json();
  assert.deepEqual(payload, { error: "Voice generation failed." });
  assert.doesNotMatch(JSON.stringify(payload), /server-only-fish-key|quota/);
});

test("cached audio is scoped to the provider, so switching providers re-renders", async () => {
  const cache = new Map();
  const calls = [];
  const fetcher = async (url) => {
    calls.push(String(url));
    return new Response(new Uint8Array([73, 68, 51]), {
      status: 200,
      headers: { "Content-Type": "audio/mpeg" },
    });
  };

  let environment = { ...ELEVEN, ...FISH };
  const handler = createTtsPostHandler({ cache, environment: async () => environment, fetcher });

  await post(handler, { scriptId: "coffee-v1" });
  await post(handler, { scriptId: "coffee-v1" });
  assert.equal(calls.length, 1, "the same provider is served from cache");

  environment = { ...ELEVEN, ...FISH, TTS_PROVIDER: "fish" };
  await post(handler, { scriptId: "coffee-v1" });
  assert.equal(calls.length, 2, "a provider switch is a cache miss");
  assert.match(calls[1], /fish\.audio/);

  await post(handler, { scriptId: "coffee-v1" });
  assert.equal(calls.length, 2, "the Fish result is cached in turn");

  environment = { ...ELEVEN, ...FISH, TTS_PROVIDER: "fish", FISH_TTS_MODEL: "s2.1-pro" };
  await post(handler, { scriptId: "coffee-v1" });
  assert.equal(calls.length, 3, "a model switch is a cache miss");

  assert.equal(cache.size, 3);
  assert.doesNotMatch([...cache.keys()].join("\n"), /eleven-key|server-only-fish-key/);
});

test("malformed bodies are rejected before any provider work", async () => {
  const { calls, handler } = harness({ ...FISH, TTS_PROVIDER: "fish" });

  for (const body of [null, [], "coffee-v1", { scriptId: 7 }, {}]) {
    const response = await post(handler, body);
    assert.equal(response.status, 400);
  }

  const broken = await handler(
    new Request("http://localhost/api/tts", { method: "POST", body: "{not json" }),
  );
  assert.equal(broken.status, 400);
  assert.equal(calls.length, 0);
});
