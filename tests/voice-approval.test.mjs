import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const CURRENT_VOICE_ID = "t9akNmCDhz230CEXOYmn";
const REJECTED_VOICE_ID = "7yywI7NarzKGLfzjGy6M";

async function readText(relativePath) {
  return readFile(new URL(`../${relativePath}`, import.meta.url), "utf8");
}

async function readJson(relativePath) {
  return JSON.parse(await readText(relativePath));
}

test("approved voice roles stay distinct without changing the app default", async () => {
  const [environmentExample, liveHandoff, hookHandoff, e1, e2, e3] = await Promise.all([
    readText(".env.example"),
    readText("docs/handoffs/WS-01.md"),
    readText("docs/handoffs/WS-01.2.md"),
    readJson("docs/handoffs/evidence/WS-01.2/e1.json"),
    readJson("docs/handoffs/evidence/WS-01.2/e2.json"),
    readJson("docs/handoffs/evidence/WS-01.2/e3.json"),
  ]);

  assert.equal(e1.voiceId, CURRENT_VOICE_ID);
  assert.equal(e1.modelId, "eleven_flash_v2_5");
  assert.equal(e2.voiceId, CURRENT_VOICE_ID);
  assert.equal(e2.modelId, "eleven_v3");
  assert.equal(e3.voiceId, REJECTED_VOICE_ID);
  assert.notEqual(e3.voiceId, e1.voiceId);

  assert.match(environmentExample, /^ELEVENLABS_VOICE_ID=t9akNmCDhz230CEXOYmn$/m);
  assert.match(environmentExample, /^ELEVENLABS_MODEL_ID=eleven_flash_v2_5$/m);
  assert.doesNotMatch(environmentExample, new RegExp(REJECTED_VOICE_ID));

  assert.match(liveHandoff, /WS-01\.1/);
  assert.match(liveHandoff, /Live Coach Voice = E1/);
  assert.match(hookHandoff, /Expressive Hook Voice = E2/);
  assert.match(hookHandoff, /E3 = غير مختار/);
});
