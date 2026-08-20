import type { ElevenLabsSpeechGeneration } from "./elevenlabs.ts";

export const HOOK_COACH_VOICE_SETTINGS = {
  stability: 0.5,
  similarity_boost: 0.75,
  style: 0,
  use_speaker_boost: true,
  speed: 1,
} as const;

export const HOOK_COACH_SEED = 20260820;
export const HOOK_COACH_V3_TIMEOUT_MS = 60_000;

export const HOOK_COACH_VOICE_DESCRIPTION =
  "A Saudi male coach in his early thirties with a strong, energetic and commanding chest voice. He speaks natural conversational Saudi Arabic with a broadly understandable neutral Saudi accent. His personality is impatient, sarcastic, cocky and theatrically angry, with sharp comedic timing, forceful shouting, dismissive scoffs and short arrogant laughs. He must remain clear and intelligible even while angry. When switching to English, he speaks in a clean, confident General American accent with native-like pronunciation, strong articulation and no exaggerated Arabic accent. The voice should sound like a real confrontational coach, not a radio announcer, cartoon villain or emotionless AI voice.";

export const HOOK_COACH_VOICE_DESIGN = {
  modelId: "eleven_ttv_v3",
  seed: HOOK_COACH_SEED,
} as const;

const HOOK_COACH_TEXT = `اسمعني زيّن! أنا ما أحب أعيد كلامي مرتين. إذا جيت تناقشني، ركّز وافهم الموضوع أول!

Listen carefully. I am NOT going to repeat this again. Your English will NEVER improve if you keep ignoring the same mistake.

أنت قلت: I go to the market yesterday. يا أهبل، غلط! الصحيح هو: I went to the market yesterday.

I went to the market yesterday. Say it again—CLEARLY—and DO NOT swallow the words.

ممتاز... أخيرًا قلتها بطريقة صحيحة. الحين نقدر نكمل.`;

const HOOK_COACH_V3_TEXT = `[angry] [shouts] اسمعني زيّن! أنا ما أحب أعيد كلامي مرتين. إذا جيت تناقشني، ركّز وافهم الموضوع أول!

[sighs] Listen carefully. I am not going to repeat this again. Your English will never improve if you keep ignoring the same mistake.

[scoffs] أنت قلت: I go to the market yesterday. يا أهبل، غلط! الصحيح هو: I went to the market yesterday.

[angry] I went to the market yesterday. Say it again—clearly—and do not swallow the words.

[laughs] [sarcastic] ممتاز... أخيرًا قلتها بطريقة صحيحة. الحين نقدر نكمل.`;

type VoiceScript = {
  text: string;
  generation?: ElevenLabsSpeechGeneration;
};

export const VOICE_SCRIPTS = {
  "coffee-v1": {
    text: "حلو، فهمتك. بس خلنا نخليها طبيعية أكثر. I'd like to order a flat white, please. ممتاز! الحين جرّب تقولها مرة ثانية.",
  },
  "hook-coach-v1-flash": {
    text: HOOK_COACH_TEXT,
    generation: {
      voiceSettings: HOOK_COACH_VOICE_SETTINGS,
      seed: HOOK_COACH_SEED,
    },
  },
  "hook-coach-v1-v3": {
    text: HOOK_COACH_V3_TEXT,
    generation: {
      voiceSettings: HOOK_COACH_VOICE_SETTINGS,
      seed: HOOK_COACH_SEED,
      timeoutMs: HOOK_COACH_V3_TIMEOUT_MS,
    },
  },
} as const satisfies Record<string, VoiceScript>;

export type VoiceScriptId = keyof typeof VOICE_SCRIPTS;

export function getVoiceScript(scriptId: string): VoiceScript | null {
  if (!Object.prototype.hasOwnProperty.call(VOICE_SCRIPTS, scriptId)) return null;
  return VOICE_SCRIPTS[scriptId as VoiceScriptId];
}
