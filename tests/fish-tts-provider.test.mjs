import assert from "node:assert/strict";
import test from "node:test";

import {
  buildFishTtsRequest,
  describeFishTtsConfiguration,
  FISH_TTS_CHUNK_LENGTH,
  FISH_TTS_DEFAULT_MODEL,
  FISH_TTS_LATENCY,
  FISH_TTS_MAX_TEXT_LENGTH,
  FISH_TTS_URL,
  FishTtsConfigurationError,
  FishTtsProviderError,
  FishTtsRequestError,
  generateFishSpeech,
  isAudioContentType,
  redactFishTtsRequest,
  resolveFishVoiceAlias,
} from "../lib/voice/fish.ts";

const VOICE_E = "484c034fdef64ec38fe3f5b7ce5a5543";
const KEY = "server-only-fish-key";
const ENV = { FISH_API_KEY: KEY };

function audioResponder(calls) {
  return async (url, init) => {
    calls.push({ url, init });
    return new Response(new Uint8Array([73, 68, 51]), {
      status: 200,
      headers: { "Content-Type": "audio/mpeg" },
    });
  };
}

test("Fish request targets the documented endpoint with the EXP-07A settings", () => {
  const plan = buildFishTtsRequest("Order a flat white, please.", ENV);

  assert.equal(plan.url, FISH_TTS_URL);
  assert.equal(plan.url, "https://api.fish.audio/v1/tts");
  assert.equal(plan.method, "POST");
  assert.equal(plan.headers.Authorization, `Bearer ${KEY}`);
  assert.equal(plan.headers["Content-Type"], "application/json");
  assert.equal(plan.headers.Accept, "audio/mpeg");
  assert.equal(plan.headers.model, "s2.1-pro-free");
  assert.equal(plan.headers.model, FISH_TTS_DEFAULT_MODEL);

  assert.deepEqual(plan.body, {
    text: "Order a flat white, please.",
    format: "mp3",
    latency: "balanced",
    chunk_length: 150,
    normalize: true,
    reference_id: VOICE_E,
  });
  assert.equal(plan.body.latency, FISH_TTS_LATENCY);
  assert.equal(plan.body.chunk_length, FISH_TTS_CHUNK_LENGTH);
});

test("Voice E is resolved from the server-side alias only", () => {
  assert.equal(resolveFishVoiceAlias("voice-e"), VOICE_E);
  assert.equal(resolveFishVoiceAlias("voice-x"), null);
  assert.equal(resolveFishVoiceAlias(VOICE_E), null, "a raw reference id is not itself an alias");
  assert.equal(resolveFishVoiceAlias("__proto__"), null);
  assert.equal(resolveFishVoiceAlias("constructor"), null);

  assert.throws(() => buildFishTtsRequest("hello", ENV, VOICE_E), FishTtsRequestError);
  assert.throws(() => buildFishTtsRequest("hello", ENV, "attacker-voice"), FishTtsRequestError);
});

test("FISH_TTS_MODEL and FISH_TTS_REFERENCE_ID override server-side only", () => {
  const overridden = buildFishTtsRequest("hello", {
    ...ENV,
    FISH_TTS_MODEL: "s2.1-pro",
    FISH_TTS_REFERENCE_ID: "operator-chosen-reference",
  });

  assert.equal(overridden.headers.model, "s2.1-pro");
  assert.equal(overridden.body.reference_id, "operator-chosen-reference");

  const blank = buildFishTtsRequest("hello", { ...ENV, FISH_TTS_MODEL: "   " });
  assert.equal(blank.headers.model, FISH_TTS_DEFAULT_MODEL);
});

test("empty, whitespace and oversized text are refused before any request is built", () => {
  assert.throws(() => buildFishTtsRequest("", ENV), FishTtsRequestError);
  assert.throws(() => buildFishTtsRequest("   \n\t ", ENV), FishTtsRequestError);
  assert.throws(() => buildFishTtsRequest("a".repeat(FISH_TTS_MAX_TEXT_LENGTH + 1), ENV), FishTtsRequestError);

  const atLimit = buildFishTtsRequest("a".repeat(FISH_TTS_MAX_TEXT_LENGTH), ENV);
  assert.equal(atLimit.body.text.length, FISH_TTS_MAX_TEXT_LENGTH);
});

test("a missing key raises a configuration error and never builds a request", () => {
  assert.throws(() => buildFishTtsRequest("hello", {}), FishTtsConfigurationError);
  assert.throws(() => buildFishTtsRequest("hello", { FISH_API_KEY: "  " }), FishTtsConfigurationError);
});

test("the redacted plan and the configuration summary never carry the key", () => {
  const plan = buildFishTtsRequest("hello", ENV);
  const redacted = redactFishTtsRequest(plan);

  assert.equal(redacted.headers.Authorization, "Bearer [redacted]");
  assert.doesNotMatch(JSON.stringify(redacted), new RegExp(KEY));
  assert.equal(redacted.body.reference_id, VOICE_E, "redaction keeps the non-secret shape intact");

  const summary = describeFishTtsConfiguration(ENV);
  assert.equal(summary.configured, true);
  assert.doesNotMatch(JSON.stringify(summary), new RegExp(KEY));
  assert.equal(describeFishTtsConfiguration({}).configured, false);
  assert.equal(describeFishTtsConfiguration({}).model, FISH_TTS_DEFAULT_MODEL);
});

test("generateFishSpeech sends exactly one mocked request carrying the planned shape", async () => {
  const calls = [];
  const audio = await generateFishSpeech("hello", ENV, audioResponder(calls));

  assert.deepEqual(audio, new Uint8Array([73, 68, 51]));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.fish.audio/v1/tts");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.model, "s2.1-pro-free");
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    text: "hello",
    format: "mp3",
    latency: "balanced",
    chunk_length: 150,
    normalize: true,
    reference_id: VOICE_E,
  });
  assert.ok(calls[0].init.signal, "an abort signal is always attached for the timeout");
});

test("upstream failures surface as a provider error without leaking the key", async () => {
  const upstreamStatuses = [400, 401, 429, 500];
  for (const status of upstreamStatuses) {
    await assert.rejects(
      generateFishSpeech("hello", ENV, async () => new Response(`denied ${KEY}`, { status })),
      (error) => {
        assert.ok(error instanceof FishTtsProviderError);
        assert.doesNotMatch(error.message, new RegExp(KEY));
        assert.doesNotMatch(String(error.stack ?? ""), new RegExp(KEY));
        return true;
      },
    );
  }

  await assert.rejects(
    generateFishSpeech("hello", ENV, async () =>
      new Response(new Uint8Array(), { status: 200, headers: { "Content-Type": "audio/mpeg" } }),
    ),
    FishTtsProviderError,
    "an empty body is refused even when the media type is right",
  );
});

test("only an audio media type is accepted, whatever the status says", async () => {
  // EXP-07A.1 case 1: a well-formed audio response is the one success path.
  const audio = await generateFishSpeech("hello", ENV, async () =>
    new Response(new Uint8Array([73, 68, 51]), {
      status: 200,
      headers: { "Content-Type": "audio/mpeg" },
    }),
  );
  assert.deepEqual(audio, new Uint8Array([73, 68, 51]));

  const accepted = ["audio/mpeg", "audio/mpeg; charset=binary", "AUDIO/MPEG", "audio/wav", " audio/mp3 "];
  for (const contentType of accepted) {
    const bytes = await generateFishSpeech("hello", ENV, async () =>
      new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "Content-Type": contentType } }),
    );
    assert.deepEqual(bytes, new Uint8Array([1, 2, 3]), `${contentType} should be accepted`);
  }

  // Cases 2-4: a 200 that is not audio must never be returned as audio.
  const refused = [
    ["application/json", JSON.stringify({ error: `no quota for ${KEY}` })],
    ["text/plain", `upstream said ${KEY} is invalid`],
    ["text/html", "<html>error</html>"],
    ["application/octet-stream", "pretending to be audio"],
    ["audio", "a bare type is not a media type"],
  ];

  for (const [contentType, body] of refused) {
    await assert.rejects(
      generateFishSpeech("hello", ENV, async () =>
        new Response(body, { status: 200, headers: { "Content-Type": contentType } }),
      ),
      (error) => {
        assert.ok(error instanceof FishTtsProviderError, `${contentType} must be refused`);
        assert.doesNotMatch(error.message, new RegExp(KEY));
        assert.doesNotMatch(error.message, /quota|invalid|<html>/);
        return true;
      },
      `${contentType} must be refused`,
    );
  }

  // A response with no Content-Type at all is refused rather than guessed.
  await assert.rejects(
    generateFishSpeech("hello", ENV, async () => {
      const response = new Response(new Uint8Array([73, 68, 51]), { status: 200 });
      response.headers.delete("Content-Type");
      return response;
    }),
    FishTtsProviderError,
  );
});

test("isAudioContentType classifies media types without guessing", () => {
  for (const value of ["audio/mpeg", "audio/wav", "audio/mpeg;charset=utf-8", "AUDIO/MP3"]) {
    assert.equal(isAudioContentType(value), true, `${value} is audio`);
  }
  for (const value of ["application/json", "text/plain", "audio", "audio/", "", null, undefined, "xaudio/mpeg"]) {
    assert.equal(isAudioContentType(value), false, `${value} is not audio`);
  }
});

test("an aborted request is reported as a provider error and clears its timer", async () => {
  await assert.rejects(
    generateFishSpeech("hello", ENV, (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(init.signal.reason));
        // Simulate a hung upstream by aborting the very signal the connector owns.
        init.signal.dispatchEvent(new Event("abort"));
      }),
    ),
    FishTtsProviderError,
  );

  await assert.rejects(
    generateFishSpeech("hello", ENV, async () => {
      throw new TypeError("network unreachable");
    }),
    FishTtsProviderError,
  );
});

test("the connector never reaches for the Fish Agent or a Knowledge Base", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../lib/voice/fish.ts", import.meta.url), "utf8");

  assert.doesNotMatch(source, /@fishaudio\/agent-client/);
  assert.doesNotMatch(source, /AgentSession|createSession|wss:\/\//);
  assert.doesNotMatch(source, /knowledge_base|kb_id|knowledgeBase/i);
  assert.doesNotMatch(source, /api\.fish\.audio\/v1\/(?!tts)/);
});
