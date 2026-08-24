import assert from "node:assert/strict";
import test from "node:test";

import { createFishTtsPostHandler } from "../app/api/fish/tts/route.ts";
import { FISH_TTS_MODEL, FISH_TTS_URL, generateFishExpressiveSpeech } from "../lib/fish/tts.ts";

const expressiveText = `[angry][shouting]
اسمعني زيّن!

[clear American English, slowly]
Listen carefully.

[laughing arrogantly][satisfied]
ممتاز.`;

test("Fish TTS sends expressive brackets unchanged to the direct production model", async () => {
  let upstream;
  const result = await generateFishExpressiveSpeech(expressiveText, { FISH_API_KEY: "unit-test-fish-key" }, async (input, init) => {
    upstream = { input: String(input), init };
    return new Response(new Uint8Array([73, 68, 51]), { headers: { "Content-Type": "audio/mpeg" } });
  });
  assert.equal(upstream.input, FISH_TTS_URL);
  assert.equal(upstream.input, "https://api.fish.audio/v1/tts");
  assert.equal(upstream.init.method, "POST");
  assert.equal(upstream.init.headers.model, FISH_TTS_MODEL);
  assert.equal(FISH_TTS_MODEL, "s2.1-pro");
  assert.equal(JSON.parse(upstream.init.body).text, expressiveText);
  assert.ok(JSON.parse(upstream.init.body).text.includes("[angry][shouting]"));
  assert.equal(result.model, FISH_TTS_MODEL);
});

test("POST /api/fish/tts accepts FISH_API_KEY without FISH_AGENT_ID", async () => {
  let calls = 0;
  const handler = createFishTtsPostHandler({
    environment: async () => ({ FISH_API_KEY: "unit-test-fish-key" }),
    fetcher: async () => { calls += 1; return new Response(new Uint8Array([73, 68, 51]), { headers: { "Content-Type": "audio/mpeg" } }); },
  });
  const response = await handler(new Request("http://localhost/api/fish/tts", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: expressiveText }),
  }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("X-Fish-TTS-Model"), "s2.1-pro");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(calls, 1);
});

test("POST /api/fish/tts returns 503 without FISH_API_KEY", async () => {
  let calls = 0;
  const handler = createFishTtsPostHandler({
    environment: async () => ({}),
    fetcher: async () => {
      calls += 1;
      return new Response(new Uint8Array([73, 68, 51]), {
        headers: { "Content-Type": "audio/mpeg" },
      });
    },
  });
  const response = await handler(new Request("http://localhost/api/fish/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: expressiveText }),
  }));

  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "service_unavailable");
  assert.equal(calls, 0);
});

test("POST /api/fish/tts maps Fish 402 to the required credit message", async () => {
  const handler = createFishTtsPostHandler({
    environment: async () => ({ FISH_API_KEY: "unit-test-fish-key" }),
    fetcher: async () => Response.json({ detail: "payment required" }, { status: 402 }),
  });
  const response = await handler(new Request("http://localhost/api/fish/tts", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: expressiveText }),
  }));
  assert.equal(response.status, 402);
  assert.deepEqual(await response.json(), { code: "fish_credit_insufficient", error: "رصيد Fish API غير كافٍ" });
});

test("POST /api/fish/tts rejects invalid input before any paid request", async () => {
  let calls = 0;
  const handler = createFishTtsPostHandler({
    environment: async () => ({ FISH_API_KEY: "unit-test-fish-key" }),
    fetcher: async () => { calls += 1; throw new Error("must not run"); },
  });
  const response = await handler(new Request("http://localhost/api/fish/tts", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "  " }),
  }));
  assert.equal(response.status, 400);
  assert.equal(calls, 0);
});
