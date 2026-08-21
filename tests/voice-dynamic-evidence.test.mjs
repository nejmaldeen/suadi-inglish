import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

import { ALLOWED_EXPRESSIVE_TAGS } from "../lib/coach/personas.ts";

const EVIDENCE_DIRECTORY = new URL("../docs/handoffs/evidence/WS-01.3/", import.meta.url);
const CURRENT_VOICE_ID = "t9akNmCDhz230CEXOYmn";

async function readEvidence(label) {
  const [metadata, audio] = await Promise.all([
    readFile(new URL(`${label}.json`, EVIDENCE_DIRECTORY), "utf8").then(JSON.parse),
    readFile(new URL(`${label}.mp3`, EVIDENCE_DIRECTORY)),
  ]);
  return { metadata, audio };
}

test("dynamic Eleven v3 evidence contains exactly two distinct verified samples", async () => {
  const files = await readdir(EVIDENCE_DIRECTORY);
  assert.deepEqual(files.filter((file) => file.endsWith(".mp3")).sort(), [
    "dynamic-one.mp3",
    "dynamic-two.mp3",
  ]);

  const samples = await Promise.all([readEvidence("dynamic-one"), readEvidence("dynamic-two")]);
  for (const { metadata, audio } of samples) {
    assert.equal(metadata.source, "elevenlabs");
    assert.equal(metadata.modelId, "eleven_v3");
    assert.equal(metadata.voiceId, CURRENT_VOICE_ID);
    assert.equal(metadata.scenarioId, "coffee-v1");
    assert.equal(metadata.firstRequestCache, "miss");
    assert.equal(metadata.secondRequestCache, "hit");
    assert.equal(metadata.contentType, "audio/mpeg");
    assert.equal(metadata.bytes, audio.byteLength);
    assert.equal(metadata.sha256, createHash("sha256").update(audio).digest("hex"));
    assert.equal(
      metadata.textSha256,
      createHash("sha256").update(metadata.text, "utf8").digest("hex"),
    );

    const tags = metadata.text.match(/\[[^\]]+\]/g) ?? [];
    assert.ok(tags.length > 0);
    assert.ok(tags.every((tag) => ALLOWED_EXPRESSIVE_TAGS.includes(tag)));
  }

  assert.notEqual(samples[0].metadata.textSha256, samples[1].metadata.textSha256);
  assert.notEqual(samples[0].metadata.sha256, samples[1].metadata.sha256);
});
