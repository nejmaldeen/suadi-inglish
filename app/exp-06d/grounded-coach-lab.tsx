"use client";

import { useMemo, useState } from "react";
import type { GroundedCoachResponse, GroundedConversationTurn } from "@/lib/coach/grounded-contracts";
import type { CefrLevel, ModuleId, ModuleInfo } from "@/lib/knowledge/contracts";
import styles from "./page.module.css";

interface LabProps {
  modules: ModuleInfo[];
  levels: CefrLevel[];
}

interface Exchange {
  learner: string;
  coach: GroundedCoachResponse;
}

export default function GroundedCoachLab({ modules, levels }: LabProps) {
  const [moduleId, setModuleId] = useState<ModuleId>(modules[0]?.id ?? "M01");
  const [level, setLevel] = useState<CefrLevel>(levels[0] ?? "A1");
  const [seed, setSeed] = useState("exp-06d-demo");
  const [transcript, setTranscript] = useState("Hello. I want to practice this lesson.");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [lastResponse, setLastResponse] = useState<GroundedCoachResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const history = useMemo<GroundedConversationTurn[]>(() => exchanges.flatMap((exchange) => [
    { role: "learner" as const, text: exchange.learner },
    { role: "coach" as const, text: exchange.coach.coach_text },
  ]).slice(-6), [exchanges]);

  async function runTurn(sessionState: "active" | "complete" = "active") {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "knowledge-grounded-v1",
          module_id: moduleId,
          cefr_level: level,
          session_seed: seed,
          learner_transcript: transcript,
          conversation_history: history,
          turn_number: exchanges.length + 1,
          session_state: sessionState,
        }),
      });
      const body = await response.json() as GroundedCoachResponse & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "تعذر تنفيذ الدور المحلي.");
      setExchanges((current) => [...current, { learner: transcript, coach: body }]);
      setLastResponse(body);
      setTranscript(body.follow_up_question ?? "Session complete.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تنفيذ الدور المحلي.");
    } finally {
      setBusy(false);
    }
  }

  function resetSession() {
    setExchanges([]);
    setLastResponse(null);
    setError(null);
  }

  return (
    <main className={styles.page} dir="rtl">
      <header className={styles.hero}>
        <p className={styles.eyebrow}>EXP-06D</p>
        <h1>مختبر المدرّب المرتكز على المعرفة</h1>
        <p>Grounded coach: Local deterministic mock — No LLM call executed</p>
      </header>

      <section className={styles.controls} aria-label="إعداد الجلسة">
        <label>الوحدة
          <select value={moduleId} onChange={(event) => { setModuleId(event.target.value as ModuleId); resetSession(); }}>
            {modules.map((module) => <option key={module.id} value={module.id}>{module.id} — {module.title_ar}</option>)}
          </select>
        </label>
        <label>المستوى
          <select value={level} onChange={(event) => { setLevel(event.target.value as CefrLevel); resetSession(); }}>
            {levels.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>بذرة الجلسة
          <input dir="ltr" value={seed} onChange={(event) => { setSeed(event.target.value); resetSession(); }} />
        </label>
        <label className={styles.transcript}>نص المتعلم
          <textarea dir="ltr" maxLength={600} rows={4} value={transcript} onChange={(event) => setTranscript(event.target.value)} />
        </label>
        <div className={styles.actions}>
          <button type="button" disabled={busy || !transcript.trim()} onClick={() => void runTurn("active")}>تنفيذ دور محلي</button>
          <button type="button" className={styles.secondary} disabled={busy || !transcript.trim()} onClick={() => void runTurn("complete")}>إنهاء بعد هذا الدور</button>
          <button type="button" className={styles.secondary} disabled={busy} onClick={resetSession}>إعادة الجلسة</button>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </section>

      <section className={styles.grid} aria-live="polite">
        <article className={styles.card}>
          <h2>الأدوار المحلية</h2>
          {exchanges.length === 0 && <p className={styles.muted}>لم يُنفذ أي دور بعد.</p>}
          {exchanges.map((exchange, index) => (
            <div className={styles.turn} key={`${exchange.coach.grounding_id}-${index}`}>
              <strong>الدور {exchange.coach.turn_number}</strong>
              <p dir="ltr"><b>Learner:</b> {exchange.learner}</p>
              <p><b>Coach:</b> {exchange.coach.coach_text}</p>
            </div>
          ))}
        </article>

        <article className={styles.card}>
          <h2>نتيجة الدور الأخير</h2>
          {!lastResponse ? <p className={styles.muted}>ستظهر النتيجة بعد التنفيذ.</p> : <>
            <h3>التصحيح</h3>
            {lastResponse.correction ? <div className={styles.correction} dir="ltr">
              <del>{lastResponse.correction.original_text}</del>
              <ins>{lastResponse.correction.corrected_text}</ins>
              <small dir="rtl">{lastResponse.correction.explanation_ar}</small>
            </div> : <p>لا توجد مشكلة حقيقية تحتاج إلى تصحيح.</p>}
            <h3>سؤال المتابعة</h3>
            <p dir="ltr">{lastResponse.follow_up_question ?? "Session completed — no follow-up."}</p>
            <h3>العناصر المستخدمة</h3>
            <div className={styles.items}>
              <div><b>أهداف أساسية</b>{lastResponse.used_target_item_ids.map((id) => <code key={id}>{id}</code>)}</div>
              <div><b>مراجعة مساندة</b>{lastResponse.used_supporting_review_item_ids.length
                ? lastResponse.used_supporting_review_item_ids.map((id) => <code key={id}>{id}</code>)
                : <span className={styles.muted}>لا يوجد</span>}</div>
            </div>
          </>}
        </article>
      </section>

      <section className={styles.card}>
        <h2>JSON النهائي</h2>
        <pre dir="ltr">{lastResponse ? JSON.stringify(lastResponse, null, 2) : "{}"}</pre>
      </section>
    </main>
  );
}
