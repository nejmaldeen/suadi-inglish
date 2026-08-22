"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentSession, FishAgentError, SessionToken } from "@fishaudio/agent-client";
import {
  createPushToTalkController,
  type PushToTalkController,
} from "@/lib/speech/recorder";
import type { SpeechInputErrorCode, SpeechInputState } from "@/lib/speech/contracts";
import styles from "./page.module.css";

type ExperimentPhase =
  | "idle"
  | "connecting"
  | "listening"
  | "transcribing"
  | "thinking"
  | "speaking"
  | "ending"
  | "ended"
  | "error";

type TimingKey =
  | "sessionApi"
  | "realtimeConnect"
  | "recording"
  | "fishAsr"
  | "agentThink"
  | "endToReply";

type Timings = Partial<Record<TimingKey, number>>;

type FishSessionApiResponse = {
  sessionToken?: SessionToken;
  serverMs?: number;
  error?: string;
};

const PHASE_LABELS: Record<ExperimentPhase, string> = {
  idle: "جاهز",
  connecting: "يتصل",
  listening: "يستمع",
  transcribing: "يحوّل الصوت",
  thinking: "يفكّر",
  speaking: "يتحدث",
  ending: "ينهي الجلسة",
  ended: "انتهت الجلسة",
  error: "حدث خطأ",
};

const TIMING_LABELS: Array<{ key: TimingKey; label: string }> = [
  { key: "sessionApi", label: "إنشاء جلسة Fish" },
  { key: "realtimeConnect", label: "اتصال الوكيل الحي" },
  { key: "recording", label: "مدة التسجيل" },
  { key: "fishAsr", label: "تحويل Fish ASR" },
  { key: "agentThink", label: "من النص إلى أول صوت" },
  { key: "endToReply", label: "من نهاية التسجيل إلى أول صوت" },
];

const SPEECH_ERROR_MESSAGES: Record<SpeechInputErrorCode, string> = {
  unsupported: "التسجيل الصوتي غير مدعوم في هذا المتصفح.",
  microphone_permission: "لم يُسمح باستخدام الميكروفون. فعّل الإذن ثم حاول مرة أخرى.",
  microphone_unavailable: "تعذّر تشغيل الميكروفون. تأكد أنه غير مستخدم في تطبيق آخر.",
  no_audio: "لم يصل صوت واضح إلى Fish ASR. اضغط مطولًا وتكلّم ثم اترك الزر.",
  invalid_audio: "صيغة التسجيل غير مدعومة. جرّب من متصفح حديث.",
  audio_too_large: "التسجيل طويل جدًا. جرّب جملة أقصر.",
  provider_failed: "فشل Fish ASR في تحويل التسجيل. حاول مرة أخرى.",
  network_failed: "تعذّر الاتصال بمسار Fish ASR. تحقق من الشبكة وحاول مرة أخرى.",
};

function safeSessionError(error: unknown) {
  const fishError = error as Partial<FishAgentError>;
  if (fishError.code === "mic_permission_denied") {
    return "طلب Fish إذن الميكروفون على غير المتوقع. أعد بدء الجلسة.";
  }
  if (fishError.code === "session_expired") return "انتهت صلاحية جلسة Fish. ابدأ جلسة جديدة.";
  if (fishError.code === "connection_failed") return "تعذّر اتصال Fish Agent المباشر.";
  return "تعذّر بدء جلسة Fish Agent أو استمرارها. حاول مرة أخرى.";
}

export default function FishArabicEarExperiment() {
  const [phase, setPhase] = useState<ExperimentPhase>("idle");
  const [hasSession, setHasSession] = useState(false);
  const [isStartingRecording, setIsStartingRecording] = useState(false);
  const [userText, setUserText] = useState("");
  const [agentText, setAgentText] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [timings, setTimings] = useState<Timings>({});

  const fishSession = useRef<AgentSession | null>(null);
  const recorder = useRef<PushToTalkController | null>(null);
  const pressHeld = useRef(false);
  const attempt = useRef(0);
  const sentAttempt = useRef(0);
  const recordingStartedAt = useRef<number | null>(null);
  const recordingEndedAt = useRef<number | null>(null);
  const asrStartedAt = useRef<number | null>(null);
  const asrCompletedAt = useRef<number | null>(null);
  const replyMeasuredForAttempt = useRef(0);

  const recordTiming = useCallback((key: TimingKey, elapsedMs: number) => {
    const rounded = Math.max(0, Math.round(elapsedMs));
    setTimings((current) => ({ ...current, [key]: rounded }));
    console.info(`[EXP-04A timing] ${key}: ${rounded} ms`);
  }, []);

  const finishRecording = useCallback(() => {
    pressHeld.current = false;
    const activeRecorder = recorder.current;
    if (!activeRecorder || activeRecorder.getState().status !== "listening") return;

    const endedAt = performance.now();
    recordingEndedAt.current = endedAt;
    if (recordingStartedAt.current !== null) {
      recordTiming("recording", endedAt - recordingStartedAt.current);
    }
    activeRecorder.stop();
  }, [recordTiming]);

  useEffect(() => {
    let mounted = true;
    const activeRecorder = createPushToTalkController(
      (state: SpeechInputState) => {
        if (!mounted) return;

        if (state.status === "listening") {
          recordingStartedAt.current = performance.now();
          setPhase("listening");
          setUserText("");
          setErrorMessage("");
          return;
        }

        if (state.status === "processing") {
          const now = performance.now();
          if (recordingEndedAt.current === null) recordingEndedAt.current = now;
          asrStartedAt.current = now;
          setPhase("transcribing");
          return;
        }

        if (state.status === "completed") {
          const currentAttempt = attempt.current;
          if (sentAttempt.current === currentAttempt) return;
          sentAttempt.current = currentAttempt;

          const completedAt = performance.now();
          asrCompletedAt.current = completedAt;
          if (asrStartedAt.current !== null) {
            recordTiming("fishAsr", completedAt - asrStartedAt.current);
          }

          const activeSession = fishSession.current;
          if (!activeSession || activeSession.status !== "connected") {
            setPhase("error");
            setErrorMessage("انقطعت جلسة Fish قبل إرسال النص. ابدأ جلسة جديدة.");
            return;
          }

          setUserText(state.transcript);
          setAgentText("");
          setPhase("thinking");
          activeSession.sendUserMessage(state.transcript, { audio: true });
          return;
        }

        if (state.status === "error") {
          setPhase("error");
          setErrorMessage(
            state.errorCode
              ? SPEECH_ERROR_MESSAGES[state.errorCode]
              : "حدث خطأ غير متوقع أثناء التسجيل.",
          );
        }
      },
      {
        endpoint: "/api/fish/asr",
        fetcher: async (input, init) => {
          const response = await fetch(input, init);
          const payload = (await response.clone().json().catch(() => null)) as {
            serverMs?: unknown;
          } | null;
          if (typeof payload?.serverMs === "number") {
            console.info(`[EXP-04A timing] fishAsrServer: ${Math.round(payload.serverMs)} ms`);
          }
          return response;
        },
      },
    );

    recorder.current = activeRecorder;
    return () => {
      mounted = false;
      activeRecorder.dispose();
      if (recorder.current === activeRecorder) recorder.current = null;
    };
  }, [recordTiming]);

  useEffect(
    () => () => {
      pressHeld.current = false;
      const activeSession = fishSession.current;
      fishSession.current = null;
      if (activeSession) void activeSession.end();
    },
    [],
  );

  const measureReplyStart = useCallback(() => {
    const currentAttempt = attempt.current;
    if (!currentAttempt || replyMeasuredForAttempt.current === currentAttempt) return;
    replyMeasuredForAttempt.current = currentAttempt;
    const now = performance.now();
    if (asrCompletedAt.current !== null) {
      recordTiming("agentThink", now - asrCompletedAt.current);
    }
    if (recordingEndedAt.current !== null) {
      recordTiming("endToReply", now - recordingEndedAt.current);
    }
  }, [recordTiming]);

  const startSession = async () => {
    if (fishSession.current || phase === "connecting") return;
    setPhase("connecting");
    setErrorMessage("");
    setUserText("");
    setAgentText("");
    setTimings({});

    let startedSession: AgentSession | null = null;
    try {
      const sessionApiStartedAt = performance.now();
      const response = await fetch("/api/fish/session", { method: "POST" });
      const payload = (await response.json().catch(() => null)) as FishSessionApiResponse | null;
      recordTiming("sessionApi", performance.now() - sessionApiStartedAt);
      if (!response.ok || !payload?.sessionToken) {
        throw new Error(payload?.error || "Session request failed.");
      }

      const connectStartedAt = performance.now();
      const { AgentSession: FishAgentSession } = await import("@fishaudio/agent-client");
      startedSession = await FishAgentSession.start({
        sessionToken: payload.sessionToken,
        microphone: false,
        wakeLock: false,
        callbacks: {
          onStatusChange: (status) => {
            if (status === "connecting" || status === "reconnecting") setPhase("connecting");
          },
          onModeChange: (mode) => {
            if (mode === "thinking") setPhase("thinking");
            if (mode === "speaking") {
              setPhase("speaking");
              measureReplyStart();
            }
          },
          onAgentResponseDelta: ({ text }) => setAgentText(text),
          onAgentResponse: ({ text }) => setAgentText(text),
          onMessage: (message) => {
            if (message.role === "agent") setAgentText(message.text);
          },
          onDisconnect: () => {
            fishSession.current = null;
            setHasSession(false);
            setPhase("ended");
          },
          onError: (error) => {
            setPhase("error");
            setErrorMessage(safeSessionError(error));
          },
        },
      });

      await startedSession.setMicMuted(true);
      await startedSession.startAudio();
      fishSession.current = startedSession;
      setHasSession(true);
      recordTiming("realtimeConnect", performance.now() - connectStartedAt);
      setPhase(startedSession.mode === "speaking" ? "speaking" : "idle");
    } catch (error) {
      if (startedSession) await startedSession.end().catch(() => undefined);
      fishSession.current = null;
      setHasSession(false);
      setPhase("error");
      setErrorMessage(safeSessionError(error));
    }
  };

  const beginRecording = async () => {
    const activeSession = fishSession.current;
    const activeRecorder = recorder.current;
    if (!activeSession || activeSession.status !== "connected" || !activeRecorder) {
      setPhase("error");
      setErrorMessage("ابدأ جلسة Fish قبل استخدام زر التحدث.");
      return;
    }
    if (activeRecorder.getState().status === "listening" || isStartingRecording) return;
    if (activeRecorder.getState().status === "processing") return;

    if (activeSession.isSpeaking) activeSession.interrupt();

    attempt.current += 1;
    recordingStartedAt.current = null;
    recordingEndedAt.current = null;
    asrStartedAt.current = null;
    asrCompletedAt.current = null;
    setAgentText("");
    setErrorMessage("");
    setIsStartingRecording(true);
    try {
      await activeRecorder.start();
      if (!pressHeld.current && activeRecorder.getState().status === "listening") {
        finishRecording();
      }
    } finally {
      setIsStartingRecording(false);
    }
  };

  const endSession = async () => {
    pressHeld.current = false;
    recorder.current?.reset();
    const activeSession = fishSession.current;
    fishSession.current = null;
    if (!activeSession) {
      setHasSession(false);
      setPhase("ended");
      return;
    }

    setPhase("ending");
    try {
      await activeSession.end();
    } finally {
      setHasSession(false);
      setPhase("ended");
    }
  };

  const recordingBlocked =
    !hasSession ||
    phase === "connecting" ||
    phase === "transcribing" ||
    phase === "ending" ||
    phase === "ended";

  return (
    <main className={styles.stage}>
      <section className={styles.experiment} aria-labelledby="experiment-title">
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>EXP-04A</span>
            <h1 id="experiment-title">Fish Arabic Ear Adapter</h1>
            <p>Fish يسمع التسجيل عبر ASR منفصل، ثم يرد بصوت الوكيل الحالي.</p>
          </div>
          <div className={`${styles.status} ${styles[phase]}`} aria-live="polite">
            <i aria-hidden="true" />
            <span>{PHASE_LABELS[phase]}</span>
          </div>
        </header>

        <div className={styles.actions}>
          <button
            className={styles.startButton}
            type="button"
            onClick={() => void startSession()}
            disabled={hasSession || phase === "connecting"}
          >
            {phase === "connecting" ? "جارٍ الاتصال…" : "بدء الجلسة"}
          </button>
          <button
            className={styles.endButton}
            type="button"
            onClick={() => void endSession()}
            disabled={!hasSession || phase === "ending"}
          >
            إنهاء
          </button>
        </div>

        <section className={styles.talkPanel} aria-label="التسجيل">
          <button
            className={`${styles.pushToTalk} ${phase === "listening" ? styles.isRecording : ""}`}
            type="button"
            disabled={recordingBlocked || isStartingRecording}
            aria-label="اضغط مطولًا للتحدث واترك الزر لإرسال التسجيل"
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              pressHeld.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
              void beginRecording();
            }}
            onPointerUp={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId);
              }
              finishRecording();
            }}
            onPointerCancel={finishRecording}
            onLostPointerCapture={() => {
              if (pressHeld.current) finishRecording();
            }}
            onKeyDown={(event) => {
              if ((event.key === " " || event.key === "Enter") && !event.repeat) {
                event.preventDefault();
                pressHeld.current = true;
                void beginRecording();
              }
            }}
            onKeyUp={(event) => {
              if (event.key === " " || event.key === "Enter") {
                event.preventDefault();
                finishRecording();
              }
            }}
          >
            <span className={styles.micIcon} aria-hidden="true" />
            <strong>{phase === "listening" ? "اترك للإرسال" : "اضغط للتحدث"}</strong>
            <small>{hasSession ? "اضغط مطولًا" : "ابدأ الجلسة أولًا"}</small>
          </button>
          <p>عند بدء كلام جديد أثناء رد Fish، تتم مقاطعته تلقائيًا.</p>
        </section>

        {errorMessage && (
          <div className={styles.error} role="alert">
            <strong>لم تكتمل العملية</strong>
            <span>{errorMessage}</span>
          </div>
        )}

        <section className={styles.conversation} aria-label="نص المحادثة">
          <article className={styles.userCard}>
            <span>أنت قلت</span>
            <p dir="auto">{userText || "سيظهر تفريغ Fish ASR هنا كما قيل، من دون تصحيح مسبق."}</p>
          </article>
          <article className={styles.agentCard}>
            <span>رد Fish Agent</span>
            <p dir="auto">{agentText || "سيظهر نص رد الوكيل هنا، ويُسمع بصوته المحدد."}</p>
          </article>
        </section>

        <section className={styles.metrics} aria-labelledby="timings-title">
          <div className={styles.metricsHeading}>
            <h2 id="timings-title">قياس الزمن</h2>
            <span>ms</span>
          </div>
          <dl>
            {TIMING_LABELS.map(({ key, label }) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{timings[key] === undefined ? "—" : timings[key]?.toLocaleString("en-US")}</dd>
              </div>
            ))}
          </dl>
        </section>
      </section>
    </main>
  );
}
