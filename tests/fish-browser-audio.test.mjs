import assert from "node:assert/strict";
import test from "node:test";

import {
  convertRecordingToPcmWav,
  encodePcm16Wav,
  primeBrowserAudio,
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
