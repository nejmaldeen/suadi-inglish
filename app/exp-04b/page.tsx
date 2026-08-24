"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AudioConversionError,
  createFishAsrRequest,
  convertRecordingToDiagnosticWav,
  retainDiagnosticWav,
  safeMicrophoneTrackSettings,
  type DiagnosticLanguageMode,
  type DiagnosticWavArtifact,
} from "@/lib/fish/browser-audio";
import { runSingleFlight, type RequestLock } from "@/lib/fish/single-flight";
import styles from "./page.module.css";

const DEFAULT_EXPRESSIVE_TEXT = `[angry][shouting]
اسمعني زيّن! أنا ما أحب أعيد كلامي مرتين. إذا جيت تناقشني، ركّز وافهم الموضوع أول!

[clear American English, slowly]
Listen carefully. I am not going to repeat this again. Your English will never improve if you keep ignoring the same mistake.

[laughing arrogantly][satisfied]
ممتاز... أخيرًا قلتها بطريقة صحيحة. الحين نقدر نكمل.`;

type AsrResult = { status: "idle" | "loading" | "success" | "error"; text?: string; error?: string };
type CapturedWav = DiagnosticWavArtifact & { microphoneSettings: Record<string, boolean | number | string> };

function initialAsrResults(): Record<DiagnosticLanguageMode, AsrResult> {
  return { auto: { status: "idle" }, ar: { status: "idle" } };
}

function formatBytes(bytes: number) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

function asrErrorMessage(payload: unknown, status: number) {
  const body = payload && typeof payload === "object" ? (payload as { code?: unknown; error?: unknown }) : {};
  const detail = typeof body.error === "string" ? body.error : "فشل Fish ASR في تفريغ التسجيل.";
  const code = typeof body.code === "string" ? body.code : `HTTP_${status}`;
  return `${detail} (${code})`;
}

export default function SafeExpressiveVoiceLab() {
  const [recording, setRecording] = useState(false);
  const [converting, setConverting] = useState(false);
  const [wav, setWav] = useState<CapturedWav | null>(null);
  const [asrResults, setAsrResults] = useState(initialAsrResults);
  const [asrError, setAsrError] = useState("");
  const [expressiveText, setExpressiveText] = useState(DEFAULT_EXPRESSIVE_TEXT);
  const [ttsBusy, setTtsBusy] = useState(false);
  const [ttsError, setTtsError] = useState("");
  const [ttsAudioUrl, setTtsAudioUrl] = useState("");
  const [ttsModel, setTtsModel] = useState("");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const wavRef = useRef<CapturedWav | null>(null);
  const asrLock = useRef<RequestLock>({ active: false });
  const ttsLock = useRef<RequestLock>({ active: false });
  const ttsAudioUrlRef = useRef("");

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const storeWav = useCallback((next: CapturedWav) => {
    wavRef.current?.release();
    wavRef.current = next;
    setWav(next);
    setAsrResults(initialAsrResults());
  }, []);

  const beginRecording = useCallback(async () => {
    if (recording || converting) return;
    setAsrError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const preferred = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((mime) => MediaRecorder.isTypeSupported(mime));
      const recorder = new MediaRecorder(stream, preferred ? { mimeType: preferred } : undefined);
      const track = stream.getAudioTracks()[0];
      const microphoneSettings = track ? safeMicrophoneTrackSettings(track.getSettings()) : {};
      chunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size > 0) chunksRef.current.push(event.data); };
      recorder.onerror = () => {
        releaseStream();
        setRecording(false);
        setAsrError("تعذّر تسجيل الصوت من الميكروفون.");
      };
      recorder.onstop = async () => {
        const sourceMime = recorder.mimeType || chunksRef.current[0]?.type || "audio/webm";
        const source = new Blob(chunksRef.current, { type: sourceMime });
        chunksRef.current = [];
        releaseStream();
        setRecording(false);
        setConverting(true);
        try {
          const conversion = await convertRecordingToDiagnosticWav(source);
          const retained = retainDiagnosticWav(conversion);
          storeWav({ ...retained, microphoneSettings });
        } catch (error) {
          setAsrError(error instanceof AudioConversionError ? "تعذّر تحويل التسجيل إلى WAV PCM16 صالح." : "تعذّر تجهيز ملف WAV التشخيصي.");
        } finally {
          setConverting(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (error) {
      const name = (error as { name?: string }).name;
      setAsrError(name === "NotAllowedError" || name === "SecurityError" ? "لم يُسمح باستخدام الميكروفون. فعّل الإذن ثم حاول مرة أخرى." : "تعذّر تشغيل الميكروفون.");
      releaseStream();
    }
  }, [converting, recording, releaseStream, storeWav]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    recorder.requestData();
    recorder.stop();
  }, []);

  const transcribe = useCallback(async (mode: DiagnosticLanguageMode) => {
    const activeWav = wavRef.current;
    if (!activeWav) return;
    await runSingleFlight(asrLock.current, async () => {
      setAsrResults((current) => ({ ...current, [mode]: { status: "loading" } }));
      try {
        const response = await fetch("/api/fish/asr", createFishAsrRequest(activeWav.file, mode));
        const payload = (await response.json().catch(() => null)) as { text?: unknown } | null;
        if (!response.ok) throw new Error(asrErrorMessage(payload, response.status));
        const text = typeof payload?.text === "string" ? payload.text : "";
        if (!text) throw new Error("لم يرجع Fish ASR نصًا.");
        setAsrResults((current) => ({ ...current, [mode]: { status: "success", text } }));
      } catch (error) {
        setAsrResults((current) => ({ ...current, [mode]: { status: "error", error: error instanceof Error ? error.message : "فشل طلب ASR." } }));
      }
    });
  }, []);

  const generateTts = useCallback(async () => {
    await runSingleFlight(ttsLock.current, async () => {
      setTtsBusy(true);
      setTtsError("");
      try {
        const response = await fetch("/api/fish/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: expressiveText }),
        });
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { code?: unknown; error?: unknown } | null;
          if (response.status === 402 || payload?.code === "fish_credit_insufficient") throw new Error("رصيد Fish API غير كافٍ");
          throw new Error(typeof payload?.error === "string" ? payload.error : `فشل Fish TTS (HTTP ${response.status}).`);
        }
        const audio = await response.blob();
        const nextUrl = URL.createObjectURL(audio);
        if (ttsAudioUrlRef.current) URL.revokeObjectURL(ttsAudioUrlRef.current);
        ttsAudioUrlRef.current = nextUrl;
        setTtsAudioUrl(nextUrl);
        setTtsModel(response.headers.get("X-Fish-TTS-Model") || "غير محدد");
      } catch (error) {
        setTtsError(error instanceof Error ? error.message : "تعذّر توليد الصوت التعبيري.");
      } finally {
        setTtsBusy(false);
      }
    });
  }, [expressiveText]);

  useEffect(() => () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    releaseStream();
    wavRef.current?.release();
    if (ttsAudioUrlRef.current) URL.revokeObjectURL(ttsAudioUrlRef.current);
  }, [releaseStream]);

  const audioBusy = asrResults.auto.status === "loading" || asrResults.ar.status === "loading";

  return (
    <main className={styles.stage} dir="rtl">
      <div className={styles.lab}>
        <header>
          <span className={styles.eyebrow}>EXP-04B</span>
          <h1>Safe Expressive Voice Lab</h1>
          <p className={styles.noAgent}>هذه الصفحة لا تنشئ جلسة Fish Agent</p>
        </header>

        <section className={styles.section} aria-labelledby="asr-heading">
          <h2 id="asr-heading">اختبار ASR فقط</h2>
          <p>التسجيل يتحول محليًا إلى WAV PCM16 mono، ولا يُرسل إلى Fish إلا عند اختيار وضع التفريغ.</p>
          <button className={recording ? styles.stopButton : styles.primaryButton} type="button" onClick={recording ? stopRecording : beginRecording} disabled={converting || audioBusy}>
            {recording ? "أوقف التسجيل" : converting ? "يحوّل التسجيل إلى WAV…" : "ابدأ تسجيل اختبار ASR"}
          </button>
          {asrError ? <p className={styles.error}>{asrError}</p> : null}

          {wav ? (
            <div className={styles.artifact}>
              <audio controls preload="metadata" src={wav.objectUrl} aria-label="استمع إلى WAV المسجل" />
              <a className={styles.secondaryButton} href={wav.objectUrl} download={wav.file.name}>تنزيل WAV</a>
              <dl className={styles.facts}>
                <div><dt>MIME</dt><dd>{wav.file.type}</dd></div>
                <div><dt>الملف</dt><dd>{wav.file.name}</dd></div>
                <div><dt>الحجم</dt><dd>{formatBytes(wav.file.size)}</dd></div>
                <div><dt>المدة</dt><dd>{Math.round(wav.diagnostics.durationMs)} ms</dd></div>
                <div><dt>Sample rate</dt><dd>{wav.diagnostics.sampleRate} Hz</dd></div>
                <div><dt>القنوات</dt><dd>{wav.diagnostics.channels}</dd></div>
              </dl>
              {Object.keys(wav.microphoneSettings).length ? (
                <details className={styles.settings}><summary>إعدادات مسار الميكروفون</summary><pre>{JSON.stringify(wav.microphoneSettings, null, 2)}</pre></details>
              ) : null}
              <div className={styles.row}>
                <button type="button" onClick={() => void transcribe("auto")} disabled={audioBusy}>إعادة التفريغ — auto</button>
                <button type="button" onClick={() => void transcribe("ar")} disabled={audioBusy}>إعادة التفريغ — ar</button>
              </div>
              <div className={styles.results}>
                {(["auto", "ar"] as const).map((mode) => (
                  <article key={mode}><strong>{mode}</strong><p>{asrResults[mode].status === "loading" ? "يجري التفريغ…" : asrResults[mode].text || asrResults[mode].error || "لم يُطلب بعد."}</p></article>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        <section className={styles.section} aria-labelledby="tts-heading">
          <h2 id="tts-heading">اختبار الصوت والتعابير — دون Agent</h2>
          <label htmlFor="expressive-text">النص المرسل مباشرة إلى Fish TTS</label>
          <textarea id="expressive-text" value={expressiveText} onChange={(event) => setExpressiveText(event.target.value)} rows={12} />
          <p className={styles.warning}>الضغط على الزر سيرسل طلب TTS مدفوعًا واحدًا إلى Fish</p>
          <button className={styles.primaryButton} type="button" onClick={() => void generateTts()} disabled={ttsBusy || !expressiveText.trim()}>
            {ttsBusy ? "يجري توليد الصوت…" : "توليد الصوت التعبيري"}
          </button>
          {ttsError ? <p className={styles.error}>{ttsError}</p> : null}
          {ttsAudioUrl ? (
            <div className={styles.ttsResult}>
              <p>النموذج المستخدم: <b dir="ltr">{ttsModel}</b></p>
              <audio controls preload="metadata" src={ttsAudioUrl} aria-label="صوت Fish التعبيري" />
              <a className={styles.secondaryButton} href={ttsAudioUrl} download="fish-expressive.mp3">تنزيل الصوت</a>
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
