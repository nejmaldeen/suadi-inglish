import assert from "node:assert/strict";
import test from "node:test";

import { createSessionSummaryPostHandler } from "../app/api/session-summary/route.ts";

const environment = async () => ({
  GEMINI_API_KEY: "server-test-gemini-key",
  GEMINI_MODEL: "gemini-3.5-flash-lite",
});

function summaryRequest(body) {
  return new Request("http://localhost/api/session-summary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function validInput() {
  return {
    turns: [
      { role: "assistant", text: "What did you do yesterday?" },
      { role: "user", text: "I go to the market yesterday." },
      { role: "assistant", text: "Good effort. Use went for the past." },
      { role: "user", text: "I went to the market yesterday." },
    ],
    learnerLevel: "A2",
    learningGoal: "Talk about past activities.",
  };
}

function validSummary(overrides = {}) {
  return {
    schemaVersion: "1",
    overallScore: 78,
    summaryAr: "تواصلت بوضوح واستخدمت الماضي بشكل أفضل في المحاولة الثانية.",
    corrections: [{
      original: "I go to the market yesterday.",
      corrected: "I went to the market yesterday.",
      explanationAr: "مع yesterday نستخدم الفعل الماضي went.",
    }],
    vocabulary: [{
      word: "yesterday",
      meaningAr: "أمس",
      example: "I visited the market yesterday.",
    }],
    strengths: ["صححت الجملة في المحاولة الثانية."],
    nextFocus: "تدرّب على أفعال الماضي الشائعة.",
    ...overrides,
  };
}

function geminiResponse(output) {
  return Response.json({ status: "completed", output_text: output });
}

test("POST /api/session-summary accepts a valid transcript and uses the existing Gemini contract", async () => {
  let upstream;
  const handler = createSessionSummaryPostHandler({
    environment,
    fetcher: async (input, init) => {
      upstream = { input: String(input), init };
      return geminiResponse(JSON.stringify(validSummary()));
    },
  });

  const response = await handler(summaryRequest(validInput()));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body, validSummary());
  assert.equal(upstream.input, "https://generativelanguage.googleapis.com/v1beta/interactions");
  assert.equal(upstream.init.headers["x-goog-api-key"], "server-test-gemini-key");
  const providerBody = JSON.parse(upstream.init.body);
  assert.equal(providerBody.model, "gemini-3.5-flash-lite");
  assert.equal(providerBody.store, false);
  assert.equal(providerBody.response_format.mime_type, "application/json");
  assert.equal(providerBody.response_format.schema.additionalProperties, false);
  assert.match(providerBody.system_instruction, /Evaluate only turns whose role is user/);
  assert.deepEqual(JSON.parse(providerBody.input).turns, validInput().turns);
});

test("POST /api/session-summary rejects an empty request before calling Gemini", async (t) => {
  let calls = 0;
  const handler = createSessionSummaryPostHandler({
    environment,
    fetcher: async () => {
      calls += 1;
      return geminiResponse(JSON.stringify(validSummary()));
    },
  });

  await t.test("empty body", async () => {
    const response = await handler(summaryRequest(""));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "invalid_request");
  });

  await t.test("empty turns", async () => {
    const response = await handler(summaryRequest({ turns: [] }));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "invalid_request");
  });

  assert.equal(calls, 0);
});

test("POST /api/session-summary rejects malformed JSON returned by Gemini", async () => {
  const handler = createSessionSummaryPostHandler({
    environment,
    fetcher: async () => geminiResponse("{not valid json"),
  });

  const response = await handler(summaryRequest(validInput()));
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {
    code: "provider_failed",
    error: "Session summary generation failed.",
  });
});

test("POST /api/session-summary accepts fewer than three genuine corrections", async () => {
  const oneCorrection = validSummary();
  const handler = createSessionSummaryPostHandler({
    environment,
    fetcher: async () => geminiResponse(JSON.stringify(oneCorrection)),
  });

  const response = await handler(summaryRequest(validInput()));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.corrections.length, 1);
  assert.equal(body.corrections[0].original, validInput().turns[1].text);
});

test("POST /api/session-summary rejects a correction copied from an assistant turn", async () => {
  const invalidSummary = validSummary({
    corrections: [{
      original: "Good effort. Use went for the past.",
      corrected: "Good effort. Use went for the past.",
      explanationAr: "هذا كلام المدرب وليس المتعلم.",
    }],
  });
  const handler = createSessionSummaryPostHandler({
    environment,
    fetcher: async () => geminiResponse(JSON.stringify(invalidSummary)),
  });

  const response = await handler(summaryRequest(validInput()));
  assert.equal(response.status, 502);
});

test("POST /api/session-summary exposes a clear timeout error", async () => {
  const handler = createSessionSummaryPostHandler({
    environment,
    fetcher: async () => {
      const error = new Error("aborted");
      error.name = "AbortError";
      throw error;
    },
  });

  const response = await handler(summaryRequest(validInput()));
  assert.equal(response.status, 504);
  assert.deepEqual(await response.json(), {
    code: "provider_timeout",
    error: "Session summary generation timed out.",
  });
});
