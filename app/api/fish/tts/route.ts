import {
  FISH_TTS_MODEL,
  FishTtsConfigurationError,
  FishTtsProviderError,
  generateFishExpressiveSpeech,
  type FishTtsEnvironment,
  type FishTtsFetcher,
} from "../../../../lib/fish/tts.ts";

const MAX_TTS_TEXT_LENGTH = 5_000;

async function readFishEnvironment(): Promise<FishTtsEnvironment> {
  try {
    const workers = await import("cloudflare:workers");
    return workers.env as unknown as FishTtsEnvironment;
  } catch {
    return process.env as unknown as FishTtsEnvironment;
  }
}

function jsonError(status: number, code: string, error: string) {
  return Response.json({ code, error }, { status, headers: { "Cache-Control": "no-store" } });
}

type FishTtsHandlerDependencies = { environment?: () => Promise<FishTtsEnvironment>; fetcher?: FishTtsFetcher };

export function createFishTtsPostHandler(dependencies: FishTtsHandlerDependencies = {}) {
  const environment = dependencies.environment ?? readFishEnvironment;
  return async function post(request: Request) {
    let payload: unknown;
    try { payload = await request.json(); } catch { return jsonError(400, "invalid_request", "تعذّر قراءة نص TTS."); }
    const text = payload && typeof payload === "object" && "text" in payload ? (payload as { text?: unknown }).text : undefined;
    if (typeof text !== "string" || !text.trim()) return jsonError(400, "missing_text", "أدخل نصًا لتوليد الصوت.");
    if (text.length > MAX_TTS_TEXT_LENGTH) return jsonError(413, "text_too_long", "النص أطول من الحد المسموح لهذه التجربة.");
    try {
      const audio = await generateFishExpressiveSpeech(text, await environment(), dependencies.fetcher);
      return new Response(audio.bytes, {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": audio.contentType,
          "Content-Disposition": 'attachment; filename="fish-expressive.mp3"',
          "X-Fish-TTS-Model": audio.model,
        },
      });
    } catch (error) {
      if (error instanceof FishTtsConfigurationError) return jsonError(503, "service_unavailable", "خدمة Fish TTS غير مهيأة.");
      if (error instanceof FishTtsProviderError) {
        if (error.status === 402) return jsonError(402, "fish_credit_insufficient", "رصيد Fish API غير كافٍ");
        if (error.status === 401 || error.status === 403) return jsonError(502, "fish_auth_failed", "تعذّر التحقق من إعدادات Fish TTS.");
        if (error.status === 422) return jsonError(422, "fish_text_rejected", "رفض Fish TTS النص المرسل.");
        if (error.status === 429) return jsonError(429, "fish_rate_limited", "Fish TTS يستقبل طلبات كثيرة الآن.");
        return jsonError(502, "fish_tts_failed", "فشل Fish TTS في توليد الصوت.");
      }
      return jsonError(500, "internal_error", "حدث خطأ داخلي أثناء توليد الصوت.");
    }
  };
}

export const POST = createFishTtsPostHandler();
export { FISH_TTS_MODEL };
