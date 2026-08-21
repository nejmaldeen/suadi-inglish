import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const SAMPLES = {
  "dynamic-one": {
    coachMode: "hook",
    text: `[angry] [shouts] اسمعني زيّن! أنت قلت: I go to the market yesterday.
I went to the market yesterday.
قلها مرة ثانية بوضوح.`,
  },
  "dynamic-two": {
    coachMode: "strict",
    text: `[scoffs] لحظة... قلت vote ولا order؟
Say the word again: order.
خلنا نتأكد قبل ما أصححك.`,
  },
};

const [label, baseUrl = "http://127.0.0.1:5173"] = process.argv.slice(2);
const sample = SAMPLES[label];
if (!sample) {
  throw new Error("Usage: node tests/helpers/capture-dynamic-voice.mjs <dynamic-one|dynamic-two> [base-url]");
}

const payload = {
  source: "coach",
  scenarioId: "coffee-v1",
  coachMode: sample.coachMode,
  text: sample.text,
};

async function requestSpeech() {
  const startedAt = performance.now();
  const response = await fetch(new URL("/api/tts", baseUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  assert.equal(response.status, 200, `TTS returned HTTP ${response.status}`);
  assert.match(response.headers.get("content-type") ?? "", /^audio\/mpeg\b/i);
  assert.equal(response.headers.get("x-voice-source"), "elevenlabs");
  assert.equal(response.headers.get("x-voice-model"), "eleven_v3");

  return {
    audio: Buffer.from(await response.arrayBuffer()),
    cache: response.headers.get("x-voice-cache"),
    modelId: response.headers.get("x-voice-model"),
    voiceId: response.headers.get("x-voice-id"),
    elapsedMs: Math.round(performance.now() - startedAt),
  };
}

const first = await requestSpeech();
const second = await requestSpeech();

assert.equal(first.cache, "miss", "Restart the server before capturing the evidence");
assert.equal(second.cache, "hit");
assert.deepEqual(second.audio, first.audio);
assert.ok(first.voiceId);

const outputDirectory = path.resolve("docs/handoffs/evidence/WS-01.3");
const audioPath = path.join(outputDirectory, `${label}.mp3`);
const metadataPath = path.join(outputDirectory, `${label}.json`);
const metadata = {
  label,
  source: "elevenlabs",
  scenarioId: payload.scenarioId,
  coachMode: payload.coachMode,
  modelId: first.modelId,
  voiceId: first.voiceId,
  firstRequestCache: first.cache,
  secondRequestCache: second.cache,
  firstRequestElapsedMs: first.elapsedMs,
  secondRequestElapsedMs: second.elapsedMs,
  text: payload.text,
  textSha256: createHash("sha256").update(payload.text, "utf8").digest("hex"),
  contentType: "audio/mpeg",
  bytes: first.audio.byteLength,
  sha256: createHash("sha256").update(first.audio).digest("hex"),
};

await mkdir(outputDirectory, { recursive: true });
await writeFile(audioPath, first.audio);
await writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`, "utf8");

console.log(JSON.stringify({ ...metadata, audioPath, metadataPath }, null, 2));
