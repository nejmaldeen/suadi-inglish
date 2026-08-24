import {
  FishAuditionConfigurationError,
  FishAuditionProviderError,
  generateFishAuditionClip,
  isFishAuditionScriptId,
  isFishReferenceId,
} from "../../../../../lib/fish/audition.ts";
import { FISH_AUDITION_MODEL } from "../../../../../lib/fish/audition-contracts.ts";
import type { FishTtsEnvironment, FishTtsFetcher } from "../../../../../lib/fish/tts.ts";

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

type FishAuditionHandlerDependencies = {
  environment?: () => Promise<FishTtsEnvironment>;
  fetcher?: FishTtsFetcher;
};

export function createFishAuditionPostHandler(dependencies: FishAuditionHandlerDependencies = {}) {
  const environment = dependencies.environment ?? readFishEnvironment;

  return async function post(request: Request) {
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return jsonError(400, "invalid_request", "تعذّر قراءة طلب تجربة الصوت.");
    }

    if (!payload || typeof payload !== "object") {
      return jsonError(400, "invalid_request", "طلب تجربة الصوت غير صالح.");
    }
    const { referenceId, scriptId } = payload as { referenceId?: unknown; scriptId?: unknown };
    if (!isFishReferenceId(referenceId)) {
      return jsonError(400, "invalid_reference_id", "أدخل Fish reference_id صالحًا.");
    }
    if (!isFishAuditionScriptId(scriptId)) {
      return jsonError(400, "invalid_script", "اختبار الصوت المطلوب غير معروف.");
    }

    try {
      const audio = await generateFishAuditionClip(
        referenceId,
        scriptId,
        await environment(),
        dependencies.fetcher,
      );
      return new Response(audio.bytes, {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": audio.contentType,
          "Content-Disposition": `attachment; filename="voice-${audio.scriptId}.mp3"`,
          "X-Fish-TTS-Model": audio.model,
          "X-Fish-Audition-Script": audio.scriptId,
        },
      });
    } catch (error) {
      if (error instanceof FishAuditionConfigurationError) {
        return jsonError(503, "service_unavailable", "خدمة Fish TTS غير مهيأة.");
      }
      if (error instanceof FishAuditionProviderError) {
        if (error.status === 402) return jsonError(402, "fish_credit_insufficient", "رصيد Fish API غير كافٍ");
        if (error.status === 401 || error.status === 403) {
          return jsonError(502, "fish_auth_failed", "تعذّر التحقق من إعدادات Fish TTS.");
        }
        if (error.status === 422) return jsonError(422, "fish_request_rejected", "رفض Fish إعدادات الصوت أو المرجع.");
        if (error.status === 429) return jsonError(429, "fish_rate_limited", "Fish TTS يستقبل طلبات كثيرة الآن.");
        return jsonError(502, "fish_audition_failed", "فشل Fish TTS في توليد مقطع الاختبار.");
      }
      return jsonError(500, "internal_error", "حدث خطأ داخلي أثناء توليد مقطع الاختبار.");
    }
  };
}

export const POST = createFishAuditionPostHandler();
export { FISH_AUDITION_MODEL };
