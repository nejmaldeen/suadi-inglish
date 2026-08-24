import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { createFishAsrRequest, retainDiagnosticWav } from "../lib/fish/browser-audio.ts";
import { runSingleFlight } from "../lib/fish/single-flight.ts";

const pageSource = await readFile(new URL("../app/exp-04b/page.tsx", import.meta.url), "utf8");

test("opening EXP-04B has no Fish request or Agent startup side effect", () => {
  assert.match(pageSource, /هذه الصفحة لا تنشئ جلسة Fish Agent/);
  assert.doesNotMatch(pageSource, /\/api\/fish\/session|AgentSession|agent-client|createFishAgentSession/);
  const cleanupEffect = pageSource.match(/useEffect\(\(\) => \(\) => \{[\s\S]*?\}, \[releaseStream\]\);/)?.[0] ?? "";
  assert.ok(cleanupEffect, "the only mount effect must be cleanup-only");
  assert.doesNotMatch(cleanupEffect, /fetch\(|transcribe\(|generateTts\(/);
});

test("EXP-04B ASR and TTS actions never call the Agent route", () => {
  assert.match(pageSource, /fetch\("\/api\/fish\/asr"/);
  assert.match(pageSource, /fetch\("\/api\/fish\/tts"/);
  assert.doesNotMatch(pageSource, /\/api\/fish\/session/);
  assert.doesNotMatch(pageSource, /sendUserMessage|setMicMuted|startAudio/);
});

test("EXP-04B playback, download, auto and ar use the exact retained WAV", () => {
  const file = new File([new Uint8Array([82, 73, 70, 70, 1, 2])], "speech.wav", { type: "audio/wav" });
  let playbackInput;
  const artifact = retainDiagnosticWav({
    file,
    diagnostics: { sourceMime: "audio/webm", sourceBytes: 4, mimeType: "audio/wav", fileName: file.name, fileBytes: file.size, durationMs: 10, sampleRate: 48_000, channels: 1, frames: 480, rms: 0.1, peak: 0.2, clippedSamples: 0, level: "healthy" },
  }, {
    createObjectUrl: (blob) => { playbackInput = blob; return "blob:exp-04b-wav"; },
    revokeObjectUrl: () => undefined,
  });
  const auto = createFishAsrRequest(artifact.file, "auto");
  const ar = createFishAsrRequest(artifact.file, "ar");
  assert.strictEqual(playbackInput, file);
  assert.strictEqual(artifact.file, file);
  assert.strictEqual(auto.body, file);
  assert.strictEqual(ar.body, file);
  assert.match(pageSource, /src=\{wav\.objectUrl\}/);
  assert.match(pageSource, /href=\{wav\.objectUrl\} download=\{wav\.file\.name\}/);
  assert.match(pageSource, /createFishAsrRequest\(activeWav\.file, mode\)/);
});

test("EXP-04B preserves the required expressive prompt including brackets", () => {
  for (const marker of ["[angry][shouting]", "[clear American English, slowly]", "[laughing arrogantly][satisfied]"]) {
    assert.ok(pageSource.includes(marker), `missing ${marker}`);
  }
  assert.match(pageSource, /JSON\.stringify\(\{ text: expressiveText \}\)/);
});

test("single-flight blocks repeated clicks while one request is pending", async () => {
  const lock = { active: false };
  let calls = 0;
  let finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  const first = runSingleFlight(lock, async () => { calls += 1; await pending; return "done"; });
  const second = runSingleFlight(lock, async () => { calls += 1; return "duplicate"; });
  assert.equal(await second, undefined);
  assert.equal(calls, 1);
  finish();
  assert.equal(await first, "done");
  assert.equal(lock.active, false);
  assert.match(pageSource, /runSingleFlight\(asrLock\.current/);
  assert.match(pageSource, /runSingleFlight\(ttsLock\.current/);
  assert.match(pageSource, /disabled=\{ttsBusy \|\| !expressiveText\.trim\(\)\}/);
});

test("EXP-04B exposes manual cost controls and Fish 402 message", () => {
  for (const label of ["ابدأ تسجيل اختبار ASR", "إعادة التفريغ — auto", "إعادة التفريغ — ar", "اختبار الصوت والتعابير — دون Agent", "توليد الصوت التعبيري", "الضغط على الزر سيرسل طلب TTS مدفوعًا واحدًا إلى Fish", "رصيد Fish API غير كافٍ"]) {
    assert.ok(pageSource.includes(label), `missing ${label}`);
  }
  assert.match(pageSource, /X-Fish-TTS-Model/);
  assert.doesNotMatch(pageSource, /autoplay|setInterval|polling|retry/i);
});
