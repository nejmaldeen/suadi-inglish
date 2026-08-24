"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FISH_AUDITION_MODEL,
  FISH_AUDITION_SCRIPTS,
  FISH_AUDITION_SETTINGS,
  type FishAuditionScriptId,
} from "@/lib/fish/audition-contracts";
import { runSingleFlight, type RequestLock } from "@/lib/fish/single-flight";
import styles from "./page.module.css";

const MAX_VOICES = 6;
const VOICE_LABELS = ["Voice A", "Voice B", "Voice C", "Voice D", "Voice E", "Voice F"] as const;
const SCRIPT_META: ReadonlyArray<{ id: FishAuditionScriptId; title: string }> = [
  { id: "arabic", title: "اختبار العربية السعودية" },
  { id: "english", title: "اختبار الإنجليزية الأمريكية" },
  { id: "bilingual", title: "اختبار الانتقال بين اللغتين" },
];
const RATING_CRITERIA = [
  { id: "arabicNaturalness", label: "طبيعية العربية" },
  { id: "gulfAccent", label: "جودة اللهجة السعودية/الخليجية" },
  { id: "englishNaturalness", label: "طبيعية الإنجليزية" },
  { id: "americanPronunciation", label: "جودة النطق الأمريكي" },
  { id: "languageSwitch", label: "طبيعية الانتقال بين اللغتين" },
  { id: "nonRobotic", label: "الابتعاد عن الروبوتية" },
  { id: "personaConsistency", label: "ثبات الشخصية نفسها في اللغتين" },
] as const;

type Candidate = { id: string; privateName: string; referenceId: string };
type ClipResult = {
  status: "idle" | "loading" | "success" | "error";
  audioUrl?: string;
  error?: string;
  model?: string;
};
type Results = Record<string, ClipResult>;
type RatingCriterionId = (typeof RATING_CRITERIA)[number]["id"];
type Ratings = Record<string, Partial<Record<RatingCriterionId, string>>>;

function clipKey(candidateId: string, scriptId: FishAuditionScriptId) {
  return `${candidateId}:${scriptId}`;
}

function safeError(payload: unknown, status: number) {
  if (payload && typeof payload === "object" && "error" in payload) {
    const message = (payload as { error?: unknown }).error;
    if (typeof message === "string") return message;
  }
  return `تعذّر توليد المقطع (HTTP ${status}).`;
}

export default function BilingualVoiceAuditionLab() {
  const [candidates, setCandidates] = useState<Candidate[]>([
    { id: "candidate-1", privateName: "", referenceId: "" },
  ]);
  const [results, setResults] = useState<Results>({});
  const [ratings, setRatings] = useState<Ratings>({});
  const nextCandidateId = useRef(2);
  const requestLocks = useRef<Record<string, RequestLock>>({});
  const resultUrls = useRef<Set<string>>(new Set());

  const revokeCandidateResults = useCallback((candidateId: string) => {
    setResults((current) => {
      const next: Results = {};
      for (const [key, value] of Object.entries(current)) {
        if (key.startsWith(`${candidateId}:`)) {
          if (value.audioUrl) {
            URL.revokeObjectURL(value.audioUrl);
            resultUrls.current.delete(value.audioUrl);
          }
        } else {
          next[key] = value;
        }
      }
      return next;
    });
  }, []);

  const updateCandidate = useCallback((candidateId: string, field: "privateName" | "referenceId", value: string) => {
    setCandidates((current) => current.map((candidate) =>
      candidate.id === candidateId ? { ...candidate, [field]: value } : candidate,
    ));
    if (field === "referenceId") revokeCandidateResults(candidateId);
  }, [revokeCandidateResults]);

  const addCandidate = useCallback(() => {
    setCandidates((current) => {
      if (current.length >= MAX_VOICES) return current;
      const id = `candidate-${nextCandidateId.current}`;
      nextCandidateId.current += 1;
      return [...current, { id, privateName: "", referenceId: "" }];
    });
  }, []);

  const removeCandidate = useCallback((candidateId: string) => {
    revokeCandidateResults(candidateId);
    setCandidates((current) => current.length === 1 ? current : current.filter((candidate) => candidate.id !== candidateId));
    setRatings((current) => {
      const next = { ...current };
      delete next[candidateId];
      return next;
    });
  }, [revokeCandidateResults]);

  const generateClip = useCallback(async (candidate: Candidate, scriptId: FishAuditionScriptId) => {
    const referenceId = candidate.referenceId.trim();
    if (!referenceId) return;
    const key = clipKey(candidate.id, scriptId);
    const lock = requestLocks.current[key] ?? { active: false };
    requestLocks.current[key] = lock;

    await runSingleFlight(lock, async () => {
      setResults((current) => ({ ...current, [key]: { status: "loading" } }));
      try {
        const response = await fetch("/api/fish/tts/audition", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ referenceId, scriptId }),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(safeError(payload, response.status));
        }
        const audioUrl = URL.createObjectURL(await response.blob());
        resultUrls.current.add(audioUrl);
        setResults((current) => {
          const previous = current[key]?.audioUrl;
          if (previous) {
            URL.revokeObjectURL(previous);
            resultUrls.current.delete(previous);
          }
          return {
            ...current,
            [key]: {
              status: "success",
              audioUrl,
              model: response.headers.get("X-Fish-TTS-Model") || FISH_AUDITION_MODEL,
            },
          };
        });
      } catch (error) {
        setResults((current) => ({
          ...current,
          [key]: {
            status: "error",
            error: error instanceof Error ? error.message : "تعذّر توليد المقطع.",
          },
        }));
      }
    });
  }, []);

  const updateRating = useCallback((candidateId: string, criterion: RatingCriterionId, value: string) => {
    const normalized = value === "" ? "" : String(Math.min(10, Math.max(1, Math.round(Number(value)))));
    setRatings((current) => ({
      ...current,
      [candidateId]: { ...current[candidateId], [criterion]: normalized },
    }));
  }, []);

  useEffect(() => () => {
    for (const url of resultUrls.current) URL.revokeObjectURL(url);
    resultUrls.current.clear();
  }, []);

  return (
    <main className={styles.stage} dir="rtl">
      <div className={styles.lab}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>EXP-05</span>
            <h1>Bilingual Voice Audition Lab</h1>
            <p>مقارنة عمياء لجودة العربية السعودية والإنجليزية الأمريكية والانتقال بينهما.</p>
          </div>
          <div className={styles.modelBadge} dir="ltr">{FISH_AUDITION_MODEL}</div>
        </header>

        <div className={styles.notice}>
          هذه الجولة بلا emotion tags ولا Fish Agent. لا يحدث أي طلب إلا عند ضغط زر توليد مقطع واحد.
        </div>

        <section className={styles.setup} aria-labelledby="voices-heading">
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="voices-heading">الأصوات المرشحة</h2>
              <p>الأسماء التجريبية للتنظيم فقط؛ بطاقات الاستماع تعرض Voice A وVoice B…</p>
            </div>
            <button type="button" onClick={addCandidate} disabled={candidates.length >= MAX_VOICES}>
              إضافة صوت ({candidates.length}/{MAX_VOICES})
            </button>
          </div>

          <div className={styles.candidateInputs}>
            {candidates.map((candidate, index) => (
              <article key={candidate.id}>
                <strong dir="ltr">{VOICE_LABELS[index]}</strong>
                <label>
                  الاسم التجريبي
                  <input value={candidate.privateName} onChange={(event) => updateCandidate(candidate.id, "privateName", event.target.value)} placeholder="اسم داخلي لا يظهر في المقارنة" />
                </label>
                <label>
                  Fish reference_id
                  <input dir="ltr" value={candidate.referenceId} onChange={(event) => updateCandidate(candidate.id, "referenceId", event.target.value)} placeholder="reference_id" autoComplete="off" spellCheck={false} />
                </label>
                <button className={styles.removeButton} type="button" onClick={() => removeCandidate(candidate.id)} disabled={candidates.length === 1}>إزالة</button>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.fixedSettings} aria-label="إعدادات الاختبار الثابتة">
          <span>temperature: {FISH_AUDITION_SETTINGS.temperature}</span>
          <span>top_p: {FISH_AUDITION_SETTINGS.topP}</span>
          <span>speed: {FISH_AUDITION_SETTINGS.speed}</span>
          <span>3 طلبات منفصلة لكل صوت</span>
        </section>

        <section className={styles.auditions} aria-labelledby="auditions-heading">
          <h2 id="auditions-heading">الاستماع والتقييم الأعمى</h2>
          {candidates.map((candidate, index) => (
            <article className={styles.voiceCard} key={candidate.id}>
              <h3 dir="ltr">{VOICE_LABELS[index]}</h3>
              <div className={styles.clips}>
                {SCRIPT_META.map((script) => {
                  const key = clipKey(candidate.id, script.id);
                  const result = results[key] ?? { status: "idle" as const };
                  return (
                    <section key={script.id} className={styles.clip}>
                      <h4>{script.title}</h4>
                      <p>{FISH_AUDITION_SCRIPTS[script.id]}</p>
                      <button
                        type="button"
                        onClick={() => void generateClip(candidate, script.id)}
                        disabled={!candidate.referenceId.trim() || result.status === "loading"}
                      >
                        {result.status === "loading" ? "يجري توليد المقطع…" : "توليد هذا المقطع"}
                      </button>
                      {result.status === "success" && result.audioUrl ? (
                        <div className={styles.audioResult}>
                          <audio controls preload="metadata" src={result.audioUrl} aria-label={`${VOICE_LABELS[index]} — ${script.title}`} />
                          <small dir="ltr">{result.model}</small>
                        </div>
                      ) : null}
                      {result.status === "error" ? <p className={styles.error} role="alert">{result.error}</p> : null}
                    </section>
                  );
                })}
              </div>

              <fieldset className={styles.ratings}>
                <legend>التقييم من 10</legend>
                {RATING_CRITERIA.map((criterion) => (
                  <label key={criterion.id}>
                    <span>{criterion.label}</span>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      step="1"
                      inputMode="numeric"
                      value={ratings[candidate.id]?.[criterion.id] ?? ""}
                      onChange={(event) => updateRating(candidate.id, criterion.id, event.target.value)}
                      aria-label={`${criterion.label} — ${VOICE_LABELS[index]}`}
                    />
                    <small>/ 10</small>
                  </label>
                ))}
              </fieldset>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
