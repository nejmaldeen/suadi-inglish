import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const [
  label,
  baseUrl = "http://127.0.0.1:5173",
  outputDirectory = "docs/handoffs/evidence/WS-01",
] = process.argv.slice(2);

if (!label || !/^[a-z0-9-]+$/.test(label)) {
  throw new Error(
    "Usage: node tests/helpers/capture-voice-quality.mjs <label> [base-url] [output-dir]",
  );
}

async function requestSpeech() {
  const response = await fetch(new URL("/api/tts", baseUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scriptId: "coffee-v1" }),
  });

  assert.equal(response.status, 200, `TTS returned HTTP ${response.status}`);
  assert.match(response.headers.get("content-type") ?? "", /^audio\/mpeg\b/i);
  assert.equal(response.headers.get("x-voice-source"), "elevenlabs");

  return {
    audio: Buffer.from(await response.arrayBuffer()),
    cache: response.headers.get("x-voice-cache"),
    modelId: response.headers.get("x-voice-model"),
    voiceId: response.headers.get("x-voice-id"),
  };
}

const first = await requestSpeech();
const second = await requestSpeech();

assert.equal(first.cache, "miss", "Restart the server before capturing a candidate");
assert.equal(second.cache, "hit", "The second request must prove the in-memory cache path");
assert.deepEqual(second.audio, first.audio);
assert.ok(first.modelId);
assert.ok(first.voiceId);

const sha256 = createHash("sha256").update(first.audio).digest("hex");
const safeOutputDirectory = path.resolve(outputDirectory);
const audioPath = path.join(safeOutputDirectory, `${label}.mp3`);
const metadataPath = path.join(safeOutputDirectory, `${label}.json`);
const metadata = {
  label,
  scriptId: "coffee-v1",
  source: "elevenlabs",
  firstRequestCache: first.cache,
  secondRequestCache: second.cache,
  modelId: first.modelId,
  voiceId: first.voiceId,
  contentType: "audio/mpeg",
  bytes: first.audio.byteLength,
  sha256,
};

await mkdir(safeOutputDirectory, { recursive: true });
await writeFile(audioPath, first.audio);
await writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`, "utf8");

console.log(JSON.stringify({ ...metadata, audioPath, metadataPath }, null, 2));
