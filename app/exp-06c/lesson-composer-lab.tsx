"use client";

import { useState } from "react";
import { CEFR_LEVELS, type CefrLevel, type ModuleId, type ModuleInfo } from "@/lib/knowledge/contracts";
import type { CoverageAuditRow, LessonItemRole, LessonPlanResponse } from "@/lib/knowledge/pedagogy-contracts";
import styles from "./page.module.css";

interface Props {
  modules: ModuleInfo[];
  coverage: CoverageAuditRow[];
  goalsByModule: Record<string, string[]>;
}

export default function LessonComposerLab({ modules, coverage, goalsByModule }: Props) {
  const [moduleId, setModuleId] = useState<ModuleId>("M01");
  const [level, setLevel] = useState<CefrLevel>("A1");
  const [seed, setSeed] = useState("demo-01");
  const [goal, setGoal] = useState("");
  const [result, setResult] = useState<LessonPlanResponse | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  async function composeLesson() {
    setStatus("loading"); setResult(null);
    try {
      const response = await fetch("/api/knowledge/lesson-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ module_id: moduleId, target_cefr_level: level, session_seed: seed, ...(goal ? { session_goal: goal } : {}) }),
      });
      if (!response.ok) throw new Error("request_failed");
      setResult(await response.json() as LessonPlanResponse); setStatus("idle");
    } catch { setStatus("error"); }
  }

  function changeModule(value: ModuleId) { setModuleId(value); setGoal(""); }
  const currentGoals = goalsByModule[moduleId] ?? [];

  return <main className={styles.page}>
    <header className={styles.hero}>
      <span>EXP-06C · PEDAGOGICAL COMPOSER</span>
      <h1>خطة درس منضبطة، لا محتوى مختلق</h1>
      <p>تركيب تراكمي محلي يفصل أهداف المستوى عن المراجعة المساندة، ويجهز سياقًا محدودًا لعقل المدرّب عبر مزود وهمي حتمي فقط.</p>
    </header>

    <section className={styles.notice}><strong>LOCAL MOCK ONLY</strong><span>لا LLM، لا Fish، لا Agent، لا صوت، ولا طلب خارجي.</span></section>

    <section className={styles.controls}>
      <label>الوحدة<select value={moduleId} onChange={(event) => changeModule(event.target.value as ModuleId)}>{modules.map((module) => <option key={module.id} value={module.id}>{module.id} — {module.title_ar}</option>)}</select></label>
      <label>المستوى<select value={level} onChange={(event) => setLevel(event.target.value as CefrLevel)}>{CEFR_LEVELS.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Session seed<input dir="ltr" value={seed} maxLength={64} onChange={(event) => setSeed(event.target.value)} /></label>
      <label>هدف اختياري<select value={goal} onChange={(event) => setGoal(event.target.value)}><option value="">بدون هدف مخصص</option>{currentGoals.map((value) => <option key={value}>{value}</option>)}</select></label>
      <button type="button" onClick={composeLesson} disabled={status === "loading"}>{status === "loading" ? "جارٍ التركيب…" : "إنشاء خطة الدرس"}</button>
    </section>
    {status === "error" && <p className={styles.error}>تعذر إنشاء الخطة. تحقق من المدخلات.</p>}

    {result ? <PlanResult result={result} /> : <section className={styles.empty}><h2>ابدأ بخطة محلية</h2><p>سيظهر الفصل بين الأهداف والمراجعة وسبب كل اختيار هنا.</p></section>}

    <CoverageTable rows={coverage} />
  </main>;
}

function PlanResult({ result }: { result: LessonPlanResponse }) {
  const { plan, coach_grounding: grounding, mock_coach_exchange: exchange } = result;
  const primary = collectSelected(plan).filter((value) => value.role === "primary_target");
  const supporting = collectSelected(plan).filter((value) => value.role === "supporting_review");
  return <section className={styles.result}>
    <header className={styles.resultHeader}><div><span>{plan.module.id} · {plan.target_cefr_level}</span><h2>{plan.module.title_ar}</h2></div><code dir="ltr">{plan.plan_id}</code></header>
    <section className={styles.outcomes}><h3>نواتج التعلم</h3><ul>{plan.learning_outcomes.map((value) => <li key={value}>{value}</li>)}</ul></section>
    <div className={styles.columns}>
      <SelectionGroup title="الأهداف الأساسية" subtitle="من المستوى المستهدف فقط" items={primary} primary />
      <SelectionGroup title="المراجعة المساندة" subtitle="مستوى أدنى وموسومة supporting_review" items={supporting} />
    </div>
    <section className={styles.dialogue}><h3>الحوار الأساسي · {plan.primary_dialogue.item.cefr_level}</h3>{plan.primary_dialogue.item.turns.map((turn, index) => <p key={index}><b>{turn.speaker}</b><span dir="ltr">{turn.display_text}</span><small>{turn.meaning_ar}</small></p>)}</section>
    <section className={styles.metrics}><div><b>{plan.selection_counts.primary.total}</b><span>هدف أساسي</span></div><div><b>{plan.selection_counts.supporting_review.total}</b><span>مراجعة مساندة</span></div><div><b>{plan.source_ids.length}</b><span>مصدر مستخدم</span></div><div><b>{plan.excluded_review_item_ids.length}</b><span>مستبعد في الوحدة</span></div></section>
    {plan.constraints.shortfalls.length > 0 && <section className={styles.shortfalls}><h3>نقص موثق دون اختلاق</h3>{plan.constraints.shortfalls.map((value) => <p key={value.content_type}><code>{value.content_type}</code> {value.selected}/{value.requested} — {value.reason}</p>)}</section>}
    <section className={styles.mock}><h3>مثال المدرّب الوهمي</h3><code>{exchange.provider}</code><p dir="ltr">Learner: {exchange.learner_message}</p><p>{exchange.coach_reply_ar}</p><p dir="ltr">Coach: {exchange.coach_reply_en}</p><small>السياق المحدود: {grounding.primary_targets.length} هدفًا و{grounding.supporting_review.length} مراجعة فقط.</small></section>
    <section className={styles.reviewGate}><h3>بوابة المراجعة</h3><p>العناصر التي تحتاج مراجعة مستبعدة تمامًا: {plan.excluded_review_item_ids.join(", ") || "لا يوجد ضمن المستويات المسموحة"}. الإجمالي القانوني المستبعد: {plan.total_review_excluded_count}.</p></section>
    <details className={styles.json}><summary>عرض JSON الكامل</summary><pre dir="ltr">{JSON.stringify(result, null, 2)}</pre></details>
  </section>;
}

type DisplaySelection = {
  item: {
    id: string; cefr_level: CefrLevel; word?: string; display_text?: string;
    wrong?: string; expression_en?: string;
  };
  role: LessonItemRole;
  selection_reason: string;
};
function collectSelected(plan: LessonPlanResponse["plan"]): DisplaySelection[] {
  return [...plan.lesson_words, ...plan.phrases, plan.primary_dialogue, ...plan.common_errors, ...plan.pronunciation, ...plan.expressions];
}
function SelectionGroup({ title, subtitle, items, primary = false }: { title: string; subtitle: string; items: DisplaySelection[]; primary?: boolean }) {
  return <section className={primary ? styles.primary : styles.supporting}><h3>{title}</h3><p>{subtitle}</p>{items.map((value) => <article key={value.item.id}><code dir="ltr">{value.item.id} · {value.item.cefr_level}</code><strong dir="ltr">{displayItem(value.item)}</strong><small>{value.selection_reason}</small></article>)}</section>;
}
function displayItem(item: DisplaySelection["item"]): string { return item.word ?? item.display_text ?? item.wrong ?? item.expression_en ?? item.id; }
function CoverageTable({ rows }: { rows: CoverageAuditRow[] }) {
  return <section className={styles.coverage}><h2>تدقيق التغطية · 24 سياقًا</h2><p>العدد المساند هو كل المحتوى المعتمد المتاح من المستويات الأدنى، لا يعني اختياره كله.</p><div><table><thead><tr><th>السياق</th><th>كلمات</th><th>عبارات</th><th>حوارات</th><th>أخطاء</th><th>نطق</th><th>تعابير</th><th>الإجمالي</th><th>أساسي</th><th>مساند ممكن</th><th>الحالة</th></tr></thead><tbody>{rows.map((row) => <tr key={`${row.module.id}-${row.target_cefr_level}`} className={row.module.id === "M08" && row.target_cefr_level === "B1" ? styles.critical : undefined}><td dir="ltr">{row.module.id}/{row.target_cefr_level}</td><td>{row.exact_counts.vocabulary}</td><td>{row.exact_counts.phrases}</td><td>{row.exact_counts.dialogues}</td><td>{row.exact_counts.common_errors}</td><td>{row.exact_counts.pronunciation}</td><td>{row.exact_counts.expressions}</td><td>{row.exact_counts.total}</td><td>{row.primary_level_item_count}</td><td>{row.lower_support_item_count}</td><td>{row.is_sparse ? "قليل المحتوى" : "كافٍ"}</td></tr>)}</tbody></table></div></section>;
}
