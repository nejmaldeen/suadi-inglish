import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const pageSource = await readFile(new URL("../app/exp-04a/page.tsx", import.meta.url), "utf8");

test("EXP-04A starts a private Fish session with its internal microphone disabled", () => {
  assert.match(pageSource, /fetch\("\/api\/fish\/session", \{ method: "POST" \}\)/);
  assert.match(pageSource, /microphone: false/);
  assert.match(pageSource, /await startedSession\.setMicMuted\(true\)/);
  assert.match(pageSource, /await startedSession\.startAudio\(\)/);
  assert.doesNotMatch(pageSource, /FISH_API_KEY|test-fish-agent-id/);
});

test("EXP-04A records on press, stops on release, and interrupts spoken replies", () => {
  assert.match(pageSource, /onPointerDown=/);
  assert.match(pageSource, /onPointerUp=/);
  assert.match(pageSource, /onPointerCancel=\{finishRecording\}/);
  assert.match(pageSource, /if \(activeSession\.isSpeaking\) activeSession\.interrupt\(\)/);
  assert.match(pageSource, /endpoint: "\/api\/fish\/asr"/);
});

test("EXP-04A sends each final ASR transcript to Fish exactly once with audio enabled", () => {
  const sendCalls = pageSource.match(/sendUserMessage\(/g) ?? [];
  assert.equal(sendCalls.length, 1);
  assert.match(pageSource, /if \(sentAttempt\.current === currentAttempt\) return/);
  assert.match(pageSource, /sentAttempt\.current = currentAttempt/);
  assert.match(pageSource, /sendUserMessage\(state\.transcript, \{ audio: true \}\)/);
  assert.match(pageSource, /setUserText\(state\.transcript\)/);
});

test("EXP-04A exposes the required states, transcript cards, errors, and response timing", () => {
  for (const label of ["يتصل", "يستمع", "يحوّل الصوت", "يفكّر", "يتحدث"]) {
    assert.ok(pageSource.includes(label), `missing state label: ${label}`);
  }
  assert.match(pageSource, /أنت قلت/);
  assert.match(pageSource, /رد Fish Agent/);
  assert.match(pageSource, /role="alert"/);
  assert.match(pageSource, /recordTiming\("endToReply"/);
  assert.match(pageSource, /recordTiming\("agentThink"/);
  assert.match(pageSource, /\[EXP-04A timing\]/);
});
