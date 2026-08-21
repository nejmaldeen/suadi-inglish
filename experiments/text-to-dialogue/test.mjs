import assert from "node:assert/strict";
import test from "node:test";

import { inspectMp3, validateConfig } from "./generate-dialogue.mjs";

const validConfig = {
  variant: "A",
  title: "test",
  model: "eleven_v3",
  outputFormat: "mp3_44100_128",
  seed: 1,
  roles: [
    { order: 2, speaker: "learner", voiceId: "7yywI7NarzKGLfzjGy6M", text: "[curious] Hello?" },
    { order: 1, speaker: "coach", voiceId: "t9akNmCDhz230CEXOYmn", text: "[warmly] أهلاً." }
  ]
};

test("validates and sorts dialogue turns", () => {
  const result = validateConfig(validConfig);
  assert.deepEqual(result.roles.map((role) => role.order), [1, 2]);
  assert.equal(result.model, "eleven_v3");
  assert.equal(result.voices.length, 2);
});

test("rejects undocumented audio tags", () => {
  const config = structuredClone(validConfig);
  config.roles[0].text = "[firm] Hello.";
  assert.throws(() => validateConfig(config), /Unsupported audio tag/u);
});

test("rejects requests above the documented 2,000-character limit", () => {
  const config = structuredClone(validConfig);
  config.roles[0].text = "x".repeat(2_001);
  assert.throws(() => validateConfig(config), /limit is 2000/u);
});

test("rejects a truncated MP3 frame", () => {
  const truncatedFrame = Buffer.from([0xff, 0xfb, 0x90, 0x00, 0x00]);
  assert.throws(() => inspectMp3(truncatedFrame), /readable MP3/u);
});
