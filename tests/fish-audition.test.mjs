import assert from "node:assert/strict";
import test from "node:test";

import { createFishAuditionPostHandler } from "../app/api/fish/tts/audition/route.ts";
import {
  FISH_AUDITION_MODEL,
  FISH_AUDITION_SCRIPTS,
  FISH_AUDITION_SETTINGS,
} from "../lib/fish/audition-contracts.ts";
import { FISH_AUDITION_URL, generateFishAuditionClip } from "../lib/fish/audition.ts";

const REFERENCE_ID = "voice_reference_1234567890abcdef";
const environment = { FISH_API_KEY: "unit-test-fish-key" };

function auditionRequest(scriptId, referenceId = REFERENCE_ID) {
  return new Request("http://localhost/api/fish/tts/audition", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ referenceId, scriptId }),
  });
}

test("Fish audition uses the free model and identical fixed settings", async () => {
  let upstream;
  const result = await generateFishAuditionClip(REFERENCE_ID, "arabic", environment, async (input, init) => {
    upstream = { input: String(input), init };
    return new Response(new Uint8Array([73, 68, 51]), { headers: { "Content-Type": "audio/mpeg" } });
  });
  const body = JSON.parse(upstream.init.body);

  assert.equal(upstream.input, FISH_AUDITION_URL);
  assert.equal(upstream.input, "https://api.fish.audio/v1/tts");
  assert.equal(upstream.init.headers.model, "s2.1-pro-free");
  assert.equal(result.model, FISH_AUDITION_MODEL);
  assert.deepEqual(
    {
      temperature: body.temperature,
      topP: body.top_p,
      speed: body.prosody.speed,
    },
    FISH_AUDITION_SETTINGS,
  );
  assert.equal(body.reference_id, REFERENCE_ID);
  assert.equal(body.text, FISH_AUDITION_SCRIPTS.arabic);
});

test("each language clip is a separate request with its exact tag-free text", async () => {
  const requests = [];
  const fetcher = async (_input, init) => {
    requests.push(JSON.parse(init.body));
    return new Response(new Uint8Array([73, 68, 51]), { headers: { "Content-Type": "audio/mpeg" } });
  };

  for (const scriptId of ["arabic", "english", "bilingual"]) {
    await generateFishAuditionClip(REFERENCE_ID, scriptId, environment, fetcher);
  }

  assert.equal(requests.length, 3);
  assert.deepEqual(requests.map((request) => request.text), Object.values(FISH_AUDITION_SCRIPTS));
  for (const request of requests) {
    assert.doesNotMatch(request.text, /\[[^\]]+\]/);
    assert.equal(request.reference_id, REFERENCE_ID);
    assert.equal(request.temperature, 0.7);
    assert.equal(request.top_p, 0.7);
    assert.equal(request.prosody.speed, 1);
  }
});

test("audition route works with FISH_API_KEY only and never needs an Agent", async () => {
  let calls = 0;
  const handler = createFishAuditionPostHandler({
    environment: async () => ({ FISH_API_KEY: "unit-test-fish-key" }),
    fetcher: async () => {
      calls += 1;
      return new Response(new Uint8Array([73, 68, 51]), { headers: { "Content-Type": "audio/mpeg" } });
    },
  });
  const response = await handler(auditionRequest("english"));

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("X-Fish-TTS-Model"), "s2.1-pro-free");
  assert.equal(response.headers.get("X-Fish-Audition-Script"), "english");
  assert.equal(calls, 1);
});

test("invalid audition input and missing API key stop before Fish", async (t) => {
  await t.test("invalid reference", async () => {
    let calls = 0;
    const handler = createFishAuditionPostHandler({
      environment: async () => environment,
      fetcher: async () => { calls += 1; throw new Error("must not run"); },
    });
    const response = await handler(auditionRequest("arabic", "bad"));
    assert.equal(response.status, 400);
    assert.equal(calls, 0);
  });

  await t.test("missing key", async () => {
    let calls = 0;
    const handler = createFishAuditionPostHandler({
      environment: async () => ({}),
      fetcher: async () => { calls += 1; throw new Error("must not run"); },
    });
    const response = await handler(auditionRequest("bilingual"));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, "service_unavailable");
    assert.equal(calls, 0);
  });
});

test("audition route preserves the useful Fish credit error", async () => {
  const handler = createFishAuditionPostHandler({
    environment: async () => environment,
    fetcher: async () => Response.json({ detail: "payment required" }, { status: 402 }),
  });
  const response = await handler(auditionRequest("arabic"));
  assert.equal(response.status, 402);
  assert.deepEqual(await response.json(), {
    code: "fish_credit_insufficient",
    error: "رصيد Fish API غير كافٍ",
  });
});
