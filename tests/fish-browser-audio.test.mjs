import assert from "node:assert/strict";
import test from "node:test";

import {
  createFishAsrRequest,
  convertRecordingToDiagnosticWav,
  convertRecordingToPcmWav,
  encodePcm16Wav,
  primeBrowserAudio,
  retainDiagnosticWav,
  safeMicrophoneTrackSettings,
} from "../lib/fish/browser-audio.ts";

function ascii(buffer, start, length) {
  return new TextDecoder().decode(new Uint8Array(buffer, start, length));
}

test("PCM WAV encoding writes a real mono RIFF/WAVE container", () => {
  const wav = encodePcm16Wav({
    length: 3,
    numberOfChannels: 2,
    sampleRate: 48_000,
    getChannelData: (channel) =>
      channel === 0 ? new Float32Array([-1, 0.5, 1]) : new Float32Array([1, 0.5, -1]),
  });
  const view = new DataView(wav);

  assert.equal(ascii(wav, 0, 4), "RIFF");
  assert.equal(ascii(wav, 8, 4), "WAVE");
  assert.equal(ascii(wav, 12, 4), "fmt ");
  assert.equal(ascii(wav, 36, 4), "data");
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), 48_000);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), 6);
  assert.equal(view.getInt16(44, true), 0);
  assert.equal(view.getInt16(46, true), 16_384);
  assert.equal(view.getInt16(48, true), 0);
});

test("browser recordings are decoded and returned as actual WAV bytes", async () => {
  let closed = false;
  const recording = new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], {
    type: "audio/webm;codecs=opus",
  });
  const converted = await convertRecordingToPcmWav(recording, {
    createAudioContext: () => ({
      state: "running",
      resume: async () => undefined,
      close: async () => {
        closed = true;
      },
      decodeAudioData: async (bytes) => {
        assert.deepEqual(new Uint8Array(bytes), new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]));
        return {
          length: 2,
          numberOfChannels: 1,
          sampleRate: 44_100,
          getChannelData: () => new Float32Array([0.25, -0.25]),
        };
      },
    }),
  });

  assert.equal(converted.name, "speech.wav");
  assert.equal(converted.type, "audio/wav");
  assert.equal(ascii(await converted.arrayBuffer(), 0, 4), "RIFF");
  assert.equal(closed, true);
});

test("diagnostic WAV preserves decoded duration, rate, and boundary samples", async () => {
  const sampleRate = 48_000;
  const samples = new Float32Array(sampleRate);
  samples[0] = -0.25;
  samples[samples.length - 1] = 0.25;
  const conversion = await convertRecordingToDiagnosticWav(
    new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm;codecs=opus" }),
    {
      createAudioContext: () => ({
        state: "running",
        resume: async () => undefined,
        close: async () => undefined,
        decodeAudioData: async () => ({
          length: samples.length,
          numberOfChannels: 1,
          sampleRate,
          getChannelData: () => samples,
        }),
      }),
    },
  );
  const bytes = await conversion.file.arrayBuffer();
  const view = new DataView(bytes);

  assert.equal(conversion.diagnostics.durationMs, 1000);
  assert.equal(conversion.diagnostics.sampleRate, sampleRate);
  assert.equal(conversion.diagnostics.channels, 1);
  assert.equal(conversion.diagnostics.frames, sampleRate);
  assert.equal(conversion.diagnostics.fileBytes, 44 + sampleRate * 2);
  assert.equal(conversion.diagnostics.peak, 0.25);
  assert.ok(conversion.diagnostics.rms > 0);
  assert.equal(conversion.diagnostics.level, "weak");
  assert.equal(view.getUint32(24, true), sampleRate);
  assert.equal(view.getUint32(40, true), sampleRate * 2);
  assert.equal(view.getInt16(44, true), -8192);
  assert.equal(view.getInt16(44 + (sampleRate - 1) * 2, true), 8192);
});

test("playback URL, download artifact, and both ASR modes retain the exact same File", () => {
  const file = new File([new Uint8Array([82, 73, 70, 70])], "speech.wav", {
    type: "audio/wav",
  });
  let objectUrlInput;
  let revokedUrl;
  const artifact = retainDiagnosticWav(
    {
      file,
      diagnostics: {
        sourceMime: "audio/webm",
        sourceBytes: 4,
        mimeType: "audio/wav",
        fileName: file.name,
        fileBytes: file.size,
        durationMs: 10,
        sampleRate: 48_000,
        channels: 1,
        frames: 480,
        rms: 0.1,
        peak: 0.2,
        clippedSamples: 0,
        level: "healthy",
      },
    },
    {
      createObjectUrl: (value) => {
        objectUrlInput = value;
        return "blob:exact-wav";
      },
      revokeObjectUrl: (value) => {
        revokedUrl = value;
      },
    },
  );
  const autoRequest = createFishAsrRequest(artifact.file, "auto");
  const arRequest = createFishAsrRequest(artifact.file, "ar");

  assert.strictEqual(artifact.file, file);
  assert.strictEqual(objectUrlInput, file);
  assert.strictEqual(autoRequest.body, file);
  assert.strictEqual(arRequest.body, file);
  assert.equal(new Headers(autoRequest.headers).has("X-Fish-Language-Hint"), false);
  assert.equal(new Headers(arRequest.headers).get("X-Fish-Language-Hint"), "ar");
  assert.equal(artifact.objectUrl, "blob:exact-wav");
  artifact.release();
  assert.equal(revokedUrl, "blob:exact-wav");
});

test("microphone diagnostics omit device identifiers and retain acoustic settings", () => {
  assert.deepEqual(
    safeMicrophoneTrackSettings({
      deviceId: "private-device-id",
      groupId: "private-group-id",
      sampleRate: 48_000,
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: false,
      autoGainControl: true,
    }),
    {
      sampleRate: 48_000,
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: false,
      autoGainControl: true,
    },
  );
});

test("audio priming resumes AudioContext and starts media synchronously", async () => {
  const calls = [];
  const unlock = primeBrowserAudio({
    createAudioContext: () => ({
      state: "suspended",
      decodeAudioData: async () => { throw new Error("not used"); },
      resume: () => {
        calls.push("resume");
        return Promise.resolve();
      },
      close: () => {
        calls.push("close");
        return Promise.resolve();
      },
    }),
    createAudioElement: () => ({
      loop: false,
      volume: 0,
      src: "",
      setAttribute: () => undefined,
      play: () => {
        calls.push("play");
        return Promise.resolve();
      },
      pause: () => calls.push("pause"),
      remove: () => calls.push("remove"),
    }),
    createObjectUrl: () => "blob:silent-audio",
    revokeObjectUrl: () => calls.push("revoke"),
  });

  assert.deepEqual(calls, ["resume", "play"]);
  await unlock.ready;
  await unlock.release();
  assert.deepEqual(calls, ["resume", "play", "pause", "remove", "revoke", "close"]);
});
