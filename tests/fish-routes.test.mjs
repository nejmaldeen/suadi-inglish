import assert from "node:assert/strict";
import test from "node:test";

import { createFishAsrPostHandler } from "../app/api/fish/asr/route.ts";
import { createFishSessionPostHandler } from "../app/api/fish/session/route.ts";
import { MAX_SPEECH_FILE_BYTES } from "../lib/speech/contracts.ts";

const FISH_AGENT_ID = "test-fish-agent-id";
const environment = async () => ({
  FISH_API_KEY: "server-only-fish-key",
  FISH_AGENT_ID,
});

const sessionToken = {
  transport: "livekit",
  session_id: "session-test-id",
  expires_at: "2026-08-22T15:00:00.000Z",
  max_duration_seconds: 900,
  livekit_url: "wss://example.livekit.cloud",
  token: "short-lived-browser-session-token",
};

function audioRequest(file, languageHint) {
  const headers = {
    "Content-Type": file.type,
    "X-Audio-Filename": file.name,
  };
  if (languageHint) headers["X-Fish-Language-Hint"] = languageHint;
  return new Request("http://localhost/api/fish/asr", {
    method: "POST",
    headers,
    body: file,
  });
}

test("POST /api/fish/session mints a private agent session with server credentials", async () => {
  let upstreamRequest;
  const handler = createFishSessionPostHandler({
    environment,
    fetcher: async (input, init) => {
      upstreamRequest = { input: String(input), init };
      return Response.json(sessionToken);
    },
  });

  const response = await handler();
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(payload.sessionToken, sessionToken);
  assert.equal(typeof payload.serverMs, "number");
  assert.equal(upstreamRequest.input, "https://api.fish.audio/v1/agent/sessions");
  assert.equal(upstreamRequest.init.method, "POST");
  assert.equal(upstreamRequest.init.headers.Authorization, "Bearer server-only-fish-key");
  assert.deepEqual(JSON.parse(upstreamRequest.init.body), { agent_id: FISH_AGENT_ID });
  assert.equal(JSON.stringify(payload).includes("server-only-fish-key"), false);
});

test("POST /api/fish/session returns safe errors without leaking Fish credentials", async () => {
  const secret = "never-return-this-fish-key";
  const handler = createFishSessionPostHandler({
    environment: async () => ({ FISH_API_KEY: secret, FISH_AGENT_ID }),
    fetcher: async () => Response.json({ detail: `leaked ${secret}` }, { status: 401 }),
  });

  const response = await handler();
  const body = await response.text();
  assert.equal(response.status, 502);
  assert.equal(body.includes(secret), false);
  assert.deepEqual(JSON.parse(body), {
    code: "provider_failed",
    error: "Fish Agent session failed.",
  });
});

test("POST /api/fish/session still requires FISH_AGENT_ID", async () => {
  let upstreamCalls = 0;
  const handler = createFishSessionPostHandler({
    environment: async () => ({ FISH_API_KEY: "server-only-fish-key" }),
    fetcher: async () => {
      upstreamCalls += 1;
      return Response.json(sessionToken);
    },
  });

  const response = await handler();
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "service_unavailable");
  assert.equal(upstreamCalls, 0);
});

test("POST /api/fish/asr accepts FISH_API_KEY without FISH_AGENT_ID", async () => {
  let upstreamCalls = 0;
  const handler = createFishAsrPostHandler({
    environment: async () => ({ FISH_API_KEY: "server-only-fish-key" }),
    fetcher: async () => {
      upstreamCalls += 1;
      return Response.json({ text: "اختبار مباشر", duration: 1 });
    },
  });
  const response = await handler(
    audioRequest(new File([new Uint8Array([82, 73, 70, 70])], "speech.wav", {
      type: "audio/wav",
    })),
  );

  assert.equal(response.status, 200);
  assert.equal((await response.json()).text, "اختبار مباشر");
  assert.equal(upstreamCalls, 1);
});

test("POST /api/fish/asr returns 503 without FISH_API_KEY", async () => {
  let upstreamCalls = 0;
  const handler = createFishAsrPostHandler({
    environment: async () => ({ FISH_AGENT_ID }),
    fetcher: async () => {
      upstreamCalls += 1;
      return Response.json({ text: "unexpected" });
    },
  });
  const response = await handler(
    audioRequest(new File([new Uint8Array([82, 73, 70, 70])], "speech.wav", {
      type: "audio/wav",
    })),
  );

  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "service_unavailable");
  assert.equal(upstreamCalls, 0);
});

test("POST /api/fish/asr sends multipart audio with auto language detection", async () => {
  let upstreamRequest;
  const expected = "أمم... أبي أقول للباريستا Can I get an iced latte لو سمحت.";
  const handler = createFishAsrPostHandler({
    environment,
    fetcher: async (input, init) => {
      upstreamRequest = { input: String(input), init };
      return Response.json({ text: expected, duration: 3.42, segments: [] });
    },
  });

  const audio = new File([new Uint8Array([82, 73, 70, 70])], "saudi-mixed.wav", {
    type: "audio/wav",
  });
  const response = await handler(audioRequest(audio));
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.text, expected);
  assert.equal(payload.duration, 3.42);
  assert.equal(payload.languageMode, "auto");
  assert.equal(typeof payload.serverMs, "number");
  assert.equal(upstreamRequest.input, "https://api.fish.audio/v1/asr");
  assert.equal(upstreamRequest.init.headers.Authorization, "Bearer server-only-fish-key");
  assert.equal(upstreamRequest.init.headers["Content-Type"], undefined);
  assert.equal(upstreamRequest.init.body.get("audio").name, "saudi-mixed.wav");
  assert.equal(upstreamRequest.init.body.get("ignore_timestamps"), "true");
  assert.equal(upstreamRequest.init.body.has("language"), false);
});

test("POST /api/fish/asr applies ar only as an explicit diagnostic hint", async () => {
  let upstreamRequest;
  const bytes = new Uint8Array([82, 73, 70, 70, 9, 8, 7, 6]);
  const handler = createFishAsrPostHandler({
    environment,
    fetcher: async (input, init) => {
      upstreamRequest = { input: String(input), init };
      return Response.json({ text: "التفريغ العربي", duration: 1 });
    },
  });
  const response = await handler(
    audioRequest(new File([bytes], "same.wav", { type: "audio/wav" }), "ar"),
  );
  const payload = await response.json();
  const upstreamAudio = upstreamRequest.init.body.get("audio");

  assert.equal(response.status, 200);
  assert.equal(payload.languageMode, "ar");
  assert.equal(upstreamRequest.init.body.get("language"), "ar");
  assert.equal(upstreamRequest.init.body.get("ignore_timestamps"), "true");
  assert.deepEqual(new Uint8Array(await upstreamAudio.arrayBuffer()), bytes);
});

test("POST /api/fish/asr rejects non-diagnostic language hints before Fish", async () => {
  let upstreamCalls = 0;
  const handler = createFishAsrPostHandler({
    environment,
    fetcher: async () => {
      upstreamCalls += 1;
      return Response.json({ text: "unexpected" });
    },
  });
  const response = await handler(
    audioRequest(new File([new Uint8Array([1])], "speech.wav", { type: "audio/wav" }), "en"),
  );

  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "invalid_language_hint");
  assert.equal(upstreamCalls, 0);
});

test("Fish ASR route preserves all acceptance transcripts without correction", async (t) => {
  const phrases = [
    "وش الفرق بين I went وI have gone؟",
    "Yesterday I go to the coffee shop.",
    "أمم... أبي أقول للباريستا Can I get an iced latte لو سمحت.",
  ];

  for (const phrase of phrases) {
    await t.test(phrase, async () => {
      const handler = createFishAsrPostHandler({
        environment,
        fetcher: async () => Response.json({ text: phrase, duration: 2 }),
      });
      const response = await handler(
        audioRequest(new File([new Uint8Array([1, 2])], "speech.webm", { type: "audio/webm" })),
      );
      assert.equal((await response.json()).text, phrase);
    });
  }
});

test("POST /api/fish/asr rejects invalid audio before calling Fish", async (t) => {
  let upstreamCalls = 0;
  const handler = createFishAsrPostHandler({
    environment,
    fetcher: async () => {
      upstreamCalls += 1;
      return Response.json({ text: "unexpected" });
    },
  });

  await t.test("missing audio", async () => {
    const response = await handler(new Request("http://localhost/api/fish/asr", { method: "POST" }));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "missing_audio");
  });

  await t.test("unsupported audio", async () => {
    const response = await handler(
      audioRequest(new File(["not audio"], "speech.txt", { type: "text/plain" })),
    );
    assert.equal(response.status, 415);
    assert.equal((await response.json()).code, "invalid_audio");
  });

  await t.test("oversized audio", async () => {
    const response = await handler(
      audioRequest(
        new File([new Uint8Array(MAX_SPEECH_FILE_BYTES + 1)], "speech.webm", {
          type: "audio/webm",
        }),
      ),
    );
    assert.equal(response.status, 413);
    assert.equal((await response.json()).code, "audio_too_large");
  });

  assert.equal(upstreamCalls, 0);
});

test("POST /api/fish/asr returns safe, useful upstream diagnostics", async () => {
  const secret = "never-return-this-fish-key";
  const warnings = [];
  const handler = createFishAsrPostHandler({
    environment: async () => ({ FISH_API_KEY: secret, FISH_AGENT_ID }),
    fetcher: async () =>
      Response.json(
        { code: "unsupported_audio", message: `Unsupported container ${secret}` },
        { status: 422 },
      ),
    logger: { warn: (...values) => warnings.push(values) },
  });
  const response = await handler(
    audioRequest(new File([new Uint8Array([1])], "speech.wav", { type: "audio/wav" })),
  );
  const body = await response.text();

  assert.equal(response.status, 422);
  assert.equal(body.includes(secret), false);
  assert.deepEqual(JSON.parse(body), {
    code: "fish_audio_rejected",
    error: "Fish ASR rejected the audio file.",
    upstreamStatus: 422,
    upstreamCode: "unsupported_audio",
    upstreamMessage: "Unsupported container [redacted]",
  });
  assert.equal(JSON.stringify(warnings).includes(secret), false);
  assert.equal(warnings.length, 1);
});
