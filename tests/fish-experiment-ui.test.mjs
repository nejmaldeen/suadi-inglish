import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const pageSource = await readFile(new URL("../app/exp-04a/page.tsx", import.meta.url), "utf8");

test("EXP-04A starts a private Fish session with its internal microphone disabled", () => {
  assert.match(pageSource, /fetch\("\/api\/fish\/session", \{ method: "POST" \}\)/);
  assert.match(pageSource, /microphone: false/);
  assert.match(pageSource, /await startedSession\.setMicMuted\(true\)/);
  assert.match(pageSource, /primeBrowserAudio\(\)/);
  assert.ok(
    pageSource.indexOf("primeBrowserAudio()") <
      pageSource.indexOf('fetch("/api/fish/session", { method: "POST" })'),
    "audio must be primed synchronously before the first network await",
  );
  assert.match(pageSource, /startedSession\.setOutputVolume\(1\)/);
  assert.match(pageSource, /session\.setOutputVolume\(1\)/);
  assert.match(pageSource, /session\.startAudio\(\)/);
  assert.match(pageSource, /session\.getOutputVolume\(\) > 0\.002/);
  assert.doesNotMatch(pageSource, /FISH_API_KEY|test-fish-agent-id/);
});

test("EXP-04A records on press, stops on release, and interrupts spoken replies", () => {
  assert.match(pageSource, /onPointerDown=/);
  assert.match(pageSource, /onPointerUp=/);
  assert.match(pageSource, /onPointerCancel=\{finishRecording\}/);
  assert.match(pageSource, /if \(activeSession\.isSpeaking\) activeSession\.interrupt\(\)/);
  assert.match(pageSource, /endpoint: "\/api\/fish\/asr"/);
  assert.match(pageSource, /convertRecordingToDiagnosticWav\(recording\)/);
  assert.match(pageSource, /createFishAsrRequest\(retainedWav\.file, "auto"\)/);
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
  assert.match(pageSource, /وصل النص — بانتظار الصوت/);
  assert.match(pageSource, /بدأ الصوت المسموع/);
  assert.match(pageSource, /agent_audio_silent/);
});

test("EXP-04A exposes a collapsed A/B diagnostic for the exact uploaded WAV", () => {
  assert.match(pageSource, /<details className=\{styles\.diagnostics\}>/);
  assert.match(pageSource, /استمع إلى تسجيلك/);
  assert.match(pageSource, /تنزيل WAV التشخيصي/);
  assert.match(pageSource, /إعادة التفريغ — auto/);
  assert.match(pageSource, /إعادة التفريغ — ar/);
  assert.match(pageSource, /MIME الحقيقي/);
  assert.match(pageSource, /إعدادات microphone track الفعلية/);
  assert.match(pageSource, /RMS/);
  assert.match(pageSource, /Peak/);
  assert.match(pageSource, /durationDeltaMs/);
  assert.match(pageSource, /new Audio\(active\.objectUrl\)/);
  assert.match(pageSource, /link\.href = active\.objectUrl/);
  assert.match(pageSource, /link\.download = active\.file\.name/);
  assert.match(pageSource, /createFishAsrRequest\(active\.file, languageMode\)/);
  assert.match(pageSource, /خيار ar تشخيصي فقط/);
});
