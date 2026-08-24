export const FISH_AUDITION_MODEL = "s2.1-pro-free";
export const FISH_AUDITION_SETTINGS = {
  temperature: 0.7,
  topP: 0.7,
  speed: 1,
} as const;

export const FISH_AUDITION_SCRIPTS = {
  arabic: "هلا والله، كيفك اليوم؟ وش ودّك نتدرّب عليه؟ خذ راحتك، وإذا أخطأت عادي، بنصلحها سوا خطوة خطوة.",
  english: "Hey, how’s it going? Today we’ll practice speaking naturally. Take your time, and don’t worry if you make a mistake.",
  bilingual: "ممتاز، الجملة صحيحة. Now say it one more time, but speak a little more naturally. خذ راحتك، وأنا بساعدك.",
} as const;

export type FishAuditionScriptId = keyof typeof FISH_AUDITION_SCRIPTS;
