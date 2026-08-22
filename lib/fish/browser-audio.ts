export type DecodedAudioBufferLike = {
  length: number;
  numberOfChannels: number;
  sampleRate: number;
  getChannelData: (channel: number) => Float32Array;
};

type AudioContextLike = {
  state: string;
  decodeAudioData: (audioData: ArrayBuffer) => Promise<DecodedAudioBufferLike>;
  resume: () => Promise<void>;
  close: () => Promise<void>;
};

type AudioElementLike = {
  loop: boolean;
  volume: number;
  src: string;
  play: () => Promise<void>;
  pause: () => void;
  remove: () => void;
  setAttribute: (name: string, value: string) => void;
};

type BrowserAudioDependencies = {
  createAudioContext?: () => AudioContextLike;
  createAudioElement?: () => AudioElementLike;
  createObjectUrl?: (blob: Blob) => string;
  revokeObjectUrl?: (url: string) => void;
};

export class AudioConversionError extends Error {
  constructor() {
    super("The browser recording could not be converted to PCM WAV.");
    this.name = "AudioConversionError";
  }
}

function writeAscii(view: DataView, offset: number, value: string) {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index));
  }
}

export function encodePcm16Wav(audio: DecodedAudioBufferLike): ArrayBuffer {
  if (
    !Number.isInteger(audio.length) ||
    audio.length <= 0 ||
    !Number.isInteger(audio.numberOfChannels) ||
    audio.numberOfChannels <= 0 ||
    !Number.isFinite(audio.sampleRate) ||
    audio.sampleRate <= 0
  ) {
    throw new AudioConversionError();
  }

  const channels = Array.from({ length: audio.numberOfChannels }, (_, channel) =>
    audio.getChannelData(channel),
  );
  if (channels.some((channel) => channel.length < audio.length)) {
    throw new AudioConversionError();
  }

  const dataBytes = audio.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, Math.round(audio.sampleRate), true);
  view.setUint32(28, Math.round(audio.sampleRate) * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);

  for (let frame = 0; frame < audio.length; frame += 1) {
    let sample = 0;
    for (const channel of channels) sample += channel[frame] ?? 0;
    sample = Math.max(-1, Math.min(1, sample / channels.length));
    const pcm = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    view.setInt16(44 + frame * 2, Math.round(pcm), true);
  }
  return buffer;
}

function defaultAudioContext(): AudioContextLike {
  const AudioContextConstructor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextConstructor) throw new AudioConversionError();
  return new AudioContextConstructor() as AudioContextLike;
}

export async function convertRecordingToPcmWav(
  recording: Blob,
  dependencies: BrowserAudioDependencies = {},
): Promise<File> {
  const context = (dependencies.createAudioContext ?? defaultAudioContext)();
  try {
    const decoded = await context.decodeAudioData(await recording.arrayBuffer());
    const wav = encodePcm16Wav(decoded);
    return new File([wav], "speech.wav", { type: "audio/wav" });
  } catch (error) {
    if (error instanceof AudioConversionError) throw error;
    throw new AudioConversionError();
  } finally {
    await context.close().catch(() => undefined);
  }
}

function silentPcmWav() {
  return new Blob(
    [
      encodePcm16Wav({
        length: 800,
        numberOfChannels: 1,
        sampleRate: 8000,
        getChannelData: () => new Float32Array(800),
      }),
    ],
    { type: "audio/wav" },
  );
}

export type BrowserAudioUnlock = {
  ready: Promise<void>;
  release: () => Promise<void>;
};

export function primeBrowserAudio(
  dependencies: BrowserAudioDependencies = {},
): BrowserAudioUnlock {
  const context = (dependencies.createAudioContext ?? defaultAudioContext)();
  const element =
    dependencies.createAudioElement?.() ?? (document.createElement("audio") as AudioElementLike);
  const createObjectUrl = dependencies.createObjectUrl ?? URL.createObjectURL;
  const revokeObjectUrl = dependencies.revokeObjectUrl ?? URL.revokeObjectURL;
  const audioUrl = createObjectUrl(silentPcmWav());

  element.loop = true;
  element.volume = 0.01;
  element.src = audioUrl;
  element.setAttribute("playsinline", "");

  // Both calls happen synchronously inside the click stack. Awaiting either one
  // before starting the other would lose the browser's transient user activation.
  const contextReady = context.state === "suspended" ? context.resume() : Promise.resolve();
  const mediaReady = element.play();

  return {
    ready: Promise.all([contextReady, mediaReady]).then(() => undefined),
    release: async () => {
      element.pause();
      element.remove();
      revokeObjectUrl(audioUrl);
      await context.close().catch(() => undefined);
    },
  };
}
