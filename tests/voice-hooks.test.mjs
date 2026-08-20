import assert from "node:assert/strict";
import test from "node:test";

import {
  HOOK_COACH_SEED,
  HOOK_COACH_V3_TIMEOUT_MS,
  HOOK_COACH_VOICE_SETTINGS,
  getVoiceScript,
} from "../lib/voice/scripts.ts";

const APPROVED_V3_TAGS = new Set([
  "[angry]",
  "[shouts]",
  "[sighs]",
  "[sarcastic]",
  "[scoffs]",
  "[laughs]",
]);

function semanticText(text) {
  return text
    .replace(/\[[^\]]+\]\s*/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

test("hook coach scripts keep fixed safe wording and isolate v3 audio tags", () => {
  const coffee = getVoiceScript("coffee-v1");
  const flash = getVoiceScript("hook-coach-v1-flash");
  const v3 = getVoiceScript("hook-coach-v1-v3");

  assert.ok(coffee);
  assert.ok(flash);
  assert.ok(v3);
  assert.equal(coffee.generation, undefined);
  assert.equal(semanticText(v3.text), semanticText(flash.text));
  assert.doesNotMatch(flash.text, /\[[^\]]+\]/);

  const tags = v3.text.match(/\[[^\]]+\]/g) ?? [];
  assert.ok(tags.length > 0);
  assert.deepEqual(new Set(tags), APPROVED_V3_TAGS);

  for (const script of [flash, v3]) {
    assert.equal((script.text.match(/يا أهبل/g) ?? []).length, 1);
    assert.doesNotMatch(script.text, /يا كسلان|يا نائم|يا حيوان|يا كلب/);
    assert.deepEqual(script.generation?.voiceSettings, HOOK_COACH_VOICE_SETTINGS);
    assert.equal(script.generation?.seed, HOOK_COACH_SEED);
  }

  assert.equal(flash.generation?.timeoutMs, undefined);
  assert.equal(v3.generation?.timeoutMs, HOOK_COACH_V3_TIMEOUT_MS);
});
