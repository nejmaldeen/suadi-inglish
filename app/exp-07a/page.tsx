import {
  describeFishTtsConfiguration,
  FISH_TTS_MAX_TEXT_LENGTH,
  FISH_TTS_TIMEOUT_MS,
  type FishTtsEnvironment,
} from "@/lib/voice/fish";
import {
  DEFAULT_TTS_PROVIDER,
  resolveTtsProvider,
  TTS_PROVIDERS,
  type VoiceEnvironment,
} from "@/lib/voice/provider";

import styles from "./page.module.css";

export const READINESS_MESSAGE = "Fish TTS connector: Ready locally — Live call not executed";

async function readVoiceEnvironment(): Promise<VoiceEnvironment> {
  try {
    const workers = await import("cloudflare:workers");
    return workers.env as unknown as VoiceEnvironment;
  } catch {
    return process.env as unknown as VoiceEnvironment;
  }
}

export default async function Exp07APage() {
  const environment = await readVoiceEnvironment();
  const provider = resolveTtsProvider(environment);

  // Only the non-secret projection of the environment crosses into the render
  // tree. The API key itself is never read here, only counted as present.
  const fish = describeFishTtsConfiguration(environment as FishTtsEnvironment);

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <span className={styles.eyebrow}>EXP-07A</span>
        <h1>Fish TTS Provider</h1>
        <p>
          موصل Fish Audio خلف <code>/api/tts</code> بجانب ElevenLabs. هذه الصفحة تشخيصية فقط: تعرض
          الإعدادات المقروءة من الخادم دون أي اتصال حي ودون كشف المفتاح.
        </p>
      </header>

      <section className={styles.summary} aria-label="Provider selection">
        <div>
          <strong>{provider}</strong>
          <span>المزود المحدد (TTS_PROVIDER)</span>
        </div>
        <div>
          <strong>{DEFAULT_TTS_PROVIDER}</strong>
          <span>الافتراضي عند غياب الإعداد</span>
        </div>
        <div className={fish.configured ? styles.metricAccent : undefined}>
          <strong>{fish.configured ? "Fish configured" : "Fish not configured"}</strong>
          <span>FISH_API_KEY (خادمي فقط)</span>
        </div>
        <div>
          <strong>{TTS_PROVIDERS.join(" · ")}</strong>
          <span>القيم المقبولة</span>
        </div>
      </section>

      <section className={styles.panel} aria-label="Fish connector configuration">
        <h2>إعدادات موصل Fish</h2>
        <dl className={styles.grid}>
          <div>
            <dt>Voice</dt>
            <dd>
              <code>{fish.voiceAlias}</code>
            </dd>
          </div>
          <div>
            <dt>Model</dt>
            <dd>
              <code>{fish.model}</code>
            </dd>
          </div>
          <div>
            <dt>Format</dt>
            <dd>
              <code>{fish.format}</code>
            </dd>
          </div>
          <div>
            <dt>Latency</dt>
            <dd>
              <code>{fish.latency}</code>
            </dd>
          </div>
          <div>
            <dt>Chunk length</dt>
            <dd>
              <code>{fish.chunkLength}</code>
            </dd>
          </div>
          <div>
            <dt>Endpoint</dt>
            <dd>
              <code>{fish.endpoint}</code>
            </dd>
          </div>
          <div>
            <dt>Timeout</dt>
            <dd>
              <code>{FISH_TTS_TIMEOUT_MS} ms</code>
            </dd>
          </div>
          <div>
            <dt>Max text</dt>
            <dd>
              <code>{FISH_TTS_MAX_TEXT_LENGTH} chars</code>
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.panel} aria-label="Safety posture">
        <h2>حدود الأمان</h2>
        <ul className={styles.notes}>
          <li>معرّف الصوت يُحل على الخادم عبر الاسم المستعار فقط؛ العميل لا يرسل reference_id.</li>
          <li>لا fallback تلقائي بين المزودين — فشل المزود يُبلَّغ كما هو.</li>
          <li>لا Fish Agent ولا Knowledge Base في هذا المسار.</li>
          <li>المفتاح لا يُعرض ولا يُسجَّل ولا يصل إلى المتصفح.</li>
        </ul>
      </section>

      <p className={styles.readiness}>{READINESS_MESSAGE}</p>
    </main>
  );
}
