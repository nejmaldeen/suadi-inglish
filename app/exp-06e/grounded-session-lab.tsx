"use client";

import { useState } from "react";
import type { CefrLevel, ModuleId, ModuleInfo } from "@/lib/knowledge/contracts";
import type { GroundedLearningSession } from "@/lib/session/grounded-contracts";
import styles from "./page.module.css";

interface LabProps {
  modules: ModuleInfo[];
  levels: CefrLevel[];
}

type SessionError = { error?: string };

export default function GroundedSessionLab({ modules, levels }: LabProps) {
  const [moduleId, setModuleId] = useState<ModuleId>(modules[0]?.id ?? "M01");
  const [level, setLevel] = useState<CefrLevel>(levels[0] ?? "A1");
  const [seed, setSeed] = useState("exp-06e-demo");
  const [transcript, setTranscript] = useState("Hello. I want to practice this lesson.");
  const [session, setSession] = useState<GroundedLearningSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runAction(body: unknown) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/session/grounded", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json() as GroundedLearningSession & SessionError;
      if (!response.ok) throw new Error(result.error ?? "تعذر تنفيذ إجراء الجلسة المحلية.");
      setSession(result);
      const followUp = result.turns.at(-1)?.coach_response.follow_up_question;
      if (followUp) setTranscript(followUp);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تنفيذ إجراء الجلسة المحلية.");
    } finally {
      setBusy(false);
    }
  }

  function startSession() {
    void runAction({ action: "start", module_id: moduleId, cefr_level: level, session_seed: seed });
  }

  function submitTurn() {
    if (!session) return;
    void runAction({
      action: "submit_turn",
      session,
      learner_transcript: transcript,
      expected_turn_number: session.turn_number + 1,
    });
  }

  function completeSession() {
    if (!session) return;
    void runAction({ action: "complete", session, reason: "learner_finished" });
  }

  function getReview() {
    if (!session) return;
    void runAction({ action: "get_review", session });
  }

  const canSubmit = session?.status === "ready" || session?.status === "active";
  const summary = session?.final_summary;

  return (
    <main className={styles.page} dir="rtl">
      <header className={styles.hero}>
        <p className={styles.eyebrow}>EXP-06E</p>
        <h1>جلسة درس grounded كاملة</h1>
        <p>Grounded session: Local deterministic mode — No LLM or voice call executed</p>
      </header>

      <section className={styles.panel} aria-label="إعداد الجلسة">
        <div className={styles.settings}>
          <label>الوحدة
            <select value={moduleId} disabled={Boolean(session)} onChange={(event) => setModuleId(event.target.value as ModuleId)}>
              {modules.map((module) => <option key={module.id} value={module.id}>{module.id} — {module.title_ar}</option>)}
            </select>
          </label>
          <label>المستوى
            <select value={level} disabled={Boolean(session)} onChange={(event) => setLevel(event.target.value as CefrLevel)}>
              {levels.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label>بذرة الجلسة
            <input dir="ltr" value={seed} disabled={Boolean(session)} onChange={(event) => setSeed(event.target.value)} />
          </label>
        </div>

        {!session ? <button type="button" disabled={busy || !seed.trim()} onClick={startSession}>بدء الجلسة</button> : <>
          <div className={styles.status}>
            <span>الحالة: <b>{session.status}</b></span>
            <span>الدور: <b>{session.turn_number}/6</b></span>
            <code dir="ltr">{session.session_id}</code>
          </div>
          {canSubmit && <label className={styles.transcript}>إجابة المتعلم
            <textarea dir="ltr" rows={4} maxLength={600} value={transcript} onChange={(event) => setTranscript(event.target.value)} />
          </label>}
          <div className={styles.actions}>
            {canSubmit && <button type="button" disabled={busy || !transcript.trim()} onClick={submitTurn}>إرسال الدور التالي</button>}
            {session.status === "active" && <button type="button" className={styles.secondary} disabled={busy} onClick={completeSession}>إنهاء الجلسة</button>}
            {session.status === "completed" && <button type="button" disabled={busy} onClick={getReview}>فتح المراجعة</button>}
            <button type="button" className={styles.secondary} disabled={busy} onClick={() => { setSession(null); setError(null); }}>جلسة جديدة</button>
          </div>
        </>}
        {error && <p className={styles.error} role="alert">{error}</p>}
      </section>

      <section className={styles.grid} aria-live="polite">
        <article className={styles.card}>
          <h2>الأدوار grounded</h2>
          {!session?.turns.length && <p className={styles.muted}>ابدأ الجلسة ثم أرسل إجابة نصية.</p>}
          {session?.turns.map((turn) => <div className={styles.turn} key={turn.turn_number}>
            <strong>الدور {turn.turn_number}</strong>
            <p dir="ltr"><b>Learner:</b> {turn.learner_transcript}</p>
            <p><b>Coach:</b> {turn.coach_response.coach_text}</p>
            {turn.coach_response.correction && <p className={styles.correction} dir="ltr">
              <del>{turn.coach_response.correction.original_text}</del>
              <span>→</span>
              <ins>{turn.coach_response.correction.corrected_text}</ins>
            </p>}
          </div>)}
        </article>

        <article className={styles.card}>
          <h2>الملخص النهائي</h2>
          {!summary ? <p className={styles.muted}>يظهر الملخص عند إنهاء الجلسة أو الوصول إلى ستة أدوار.</p> : <>
            <div className={styles.score}><b>{summary.overall_score}</b><span>/100</span></div>
            <p>{summary.summary_ar}</p>
            <p className={styles.notice}>{summary.score_note_ar}</p>
            <h3>نقاط القوة</h3>
            <ul>{summary.strengths.map((strength) => <li key={strength}>{strength}</li>)}</ul>
            <h3>التصحيحات ({summary.corrections.length})</h3>
            {summary.corrections.length ? summary.corrections.map((correction) => <div key={correction.evidence_item_id} className={styles.summaryItem}>
              <code>{correction.evidence_item_id}</code>
              <span dir="ltr">{correction.original_text} → {correction.corrected_text}</span>
              <small>{correction.explanation_ar}</small>
            </div>) : <p className={styles.muted}>لا توجد تصحيحات فعلية.</p>}
            <h3>الكلمات المستهدفة ({summary.vocabulary.length})</h3>
            {summary.vocabulary.length ? summary.vocabulary.map((item) => <div key={item.item_id} className={styles.summaryItem}>
              <code>{item.item_id}</code><b dir="ltr">{item.word}</b><span>{item.meaning_ar}</span>
            </div>) : <p className={styles.muted}>لم تُستخدم كلمة أساسية في الأدوار.</p>}
            <h3>التركيز التالي</h3>
            <p>{summary.next_focus.guidance_ar}</p>
            <p>اكتمال الأهداف: {summary.lesson_goal_completion.completed_primary_targets}/{summary.lesson_goal_completion.total_primary_targets} ({summary.lesson_goal_completion.percent}%)</p>
          </>}
        </article>
      </section>

      <section className={`${styles.card} ${styles.json}`}>
        <h2>JSON</h2>
        <pre dir="ltr">{session ? JSON.stringify(session, null, 2) : "{}"}</pre>
      </section>
    </main>
  );
}
