"use client";

import { useState } from "react";

import {
  CEFR_LEVELS,
  type CefrLevel,
  type FishExportManifest,
  type KnowledgeRuntimeSummary,
  type LessonContext,
  type ModuleId,
} from "@/lib/knowledge/contracts";

import styles from "./page.module.css";

interface Props {
  summary: KnowledgeRuntimeSummary;
  fishExport: FishExportManifest;
}

const SECTION_LABELS = {
  vocabulary: "المفردات",
  phrases: "العبارات",
  dialogues: "الحوارات",
  common_errors: "الأخطاء الشائعة",
  pronunciation: "النطق",
  expressions: "الأمثال والتعابير",
} as const;

type SectionKey = keyof typeof SECTION_LABELS;

export default function KnowledgeRuntimeLab({ summary, fishExport }: Props) {
  const [moduleId, setModuleId] = useState<ModuleId>("M01");
  const [cefrLevel, setCefrLevel] = useState<CefrLevel>("A1");
  const [context, setContext] = useState<LessonContext | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  async function loadContext() {
    setStatus("loading");
    setContext(null);
    try {
      const query = new URLSearchParams({ module_id: moduleId, cefr_level: cefrLevel });
      const response = await fetch(`/api/knowledge/lesson-context?${query.toString()}`, {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("request_failed");
      setContext((await response.json()) as LessonContext);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <span className={styles.eyebrow}>EXP-06B · LOCAL KNOWLEDGE RUNTIME</span>
        <h1>مختبر سياق الدرس</h1>
        <p>
          يقرأ هذا المختبر حزمة English Foundations المحلية من الخادم، ويبني سياقًا حتميًا حسب الوحدة
          ومستوى CEFR. لا يستخدم خدمات خارجية أو توليدًا ذكيًا.
        </p>
      </section>

      <section className={styles.summary} aria-label="ملخص الحزمة">
        <Metric label="إجمالي العناصر" value={summary.counts.total} />
        <Metric label="العناصر المعتمدة" value={summary.approved_count} />
        <Metric label="مستبعدة للمراجعة" value={summary.review_excluded_count} accent />
        <Metric label="المصادر" value={summary.source_count} />
      </section>

      <section className={styles.exportStatus} aria-label="حالة تصدير Fish Knowledge">
        <div>
          <span>Fish Knowledge Export</span>
          <strong>Ready locally — Not uploaded</strong>
          <small>{fishExport.total_item_count} approved items · {fishExport.files.length} Markdown files</small>
        </div>
        <ul dir="ltr">
          {fishExport.files.map((file) => (
            <li key={file.file}><code>{file.file}</code><span>{formatBytes(file.size_bytes)}</span></li>
          ))}
        </ul>
      </section>

      <section className={styles.controls} aria-label="اختيار سياق الدرس">
        <label>
          الوحدة
          <select value={moduleId} onChange={(event) => setModuleId(event.target.value as ModuleId)}>
            {summary.modules.map((module) => (
              <option key={module.id} value={module.id}>
                {module.id} — {module.title_ar}
              </option>
            ))}
          </select>
        </label>
        <label>
          مستوى CEFR
          <select value={cefrLevel} onChange={(event) => setCefrLevel(event.target.value as CefrLevel)}>
            {CEFR_LEVELS.map((level) => (
              <option key={level} value={level}>{level}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={loadContext} disabled={status === "loading"}>
          {status === "loading" ? "جارٍ البناء…" : "بناء LessonContext"}
        </button>
      </section>

      {status === "error" && <p className={styles.error}>تعذر بناء السياق المحلي. راجع مدخلات الطلب.</p>}

      {context ? (
        <section className={styles.results} aria-live="polite">
          <header className={styles.resultHeader}>
            <div>
              <span>{context.module.id} · {context.cefr_level}</span>
              <h2>{context.module.title_ar}</h2>
            </div>
            <div className={styles.contextTotal}>{context.counts.total}<small>عنصر معتمد</small></div>
          </header>

          <div className={styles.countGrid}>
            {(Object.keys(SECTION_LABELS) as SectionKey[]).map((key) => (
              <div key={key}><strong>{context.counts[key]}</strong><span>{SECTION_LABELS[key]}</span></div>
            ))}
          </div>

          <ContentSection title="المفردات">
            {context.vocabulary.map((item) => (
              <article key={item.id} className={styles.card}>
                <IdBadge id={item.id} />
                <h3 dir="ltr">{item.word}</h3>
                <p>{item.meaning_ar}</p>
                <p className={styles.english} dir="ltr">{item.example_en}</p>
              </article>
            ))}
          </ContentSection>

          <ContentSection title="العبارات">
            {context.phrases.map((item) => (
              <article key={item.id} className={styles.card}>
                <IdBadge id={item.id} />
                <h3 className={styles.english} dir="ltr">{item.display_text}</h3>
                <p>{item.meaning_ar}</p>
                <Relationships ids={item.target_item_ids} />
              </article>
            ))}
          </ContentSection>

          <ContentSection title="الحوارات">
            {context.dialogues.map((item) => (
              <article key={item.id} className={`${styles.card} ${styles.wideCard}`}>
                <IdBadge id={item.id} />
                <div className={styles.turns}>
                  {item.turns.map((turn, index) => (
                    <div key={`${item.id}-${index}`} className={styles.turn}>
                      <b>{turn.speaker === "teacher" ? "المعلّم" : "المتعلّم"}</b>
                      <span dir="ltr">{turn.display_text}</span>
                      <small>{turn.meaning_ar}</small>
                    </div>
                  ))}
                </div>
                <Relationships ids={item.target_item_ids} />
              </article>
            ))}
          </ContentSection>

          <ContentSection title="الأخطاء الشائعة">
            {context.common_errors.map((item) => (
              <article key={item.id} className={styles.card}>
                <IdBadge id={item.id} />
                <p className={styles.wrong} dir="ltr">{item.wrong}</p>
                <p className={styles.correct} dir="ltr">{item.correct}</p>
                <p>{item.explanation_ar}</p>
              </article>
            ))}
          </ContentSection>

          <ContentSection title="النطق">
            {context.pronunciation.map((item) => (
              <article key={item.id} className={styles.card}>
                <IdBadge id={item.id} />
                <h3 dir="ltr">{item.word} · {item.ipa_en_us}</h3>
                <p>{item.coaching_tip_ar}</p>
              </article>
            ))}
          </ContentSection>

          <ContentSection title="الأمثال والتعابير">
            {context.expressions.length ? context.expressions.map((item) => (
              <article key={item.id} className={styles.card}>
                <IdBadge id={item.id} />
                <h3 dir="ltr">{item.expression_en}</h3>
                <p>{item.actual_meaning_ar}</p>
              </article>
            )) : <EmptyState text="لا توجد عناصر معتمدة؛ عناصر هذا النوع محجوبة حتى اكتمال المراجعة الأصلية." />}
          </ContentSection>

          <section className={styles.metaPanel}>
            <h2>العلاقات والمصادر</h2>
            <p><strong>{context.linked_item_ids.length}</strong> علاقة موثقة ضمن السياق.</p>
            <div className={styles.sourceList}>
              {context.sources.map((source) => (
                <a key={source.id} href={source.url} target="_blank" rel="noreferrer">
                  <span>{source.id}</span>{source.title}
                </a>
              ))}
            </div>
          </section>

          <section className={styles.exclusionPanel}>
            <h2>بوابة المراجعة</h2>
            <p>
              استُبعد <strong>{context.excluded_review_count}</strong> عنصر من هذا الاختيار، و
              <strong>{context.total_review_excluded_count}</strong> عنصرًا من الحزمة كلها.
            </p>
            <details>
              <summary>عرض قائمة العناصر المستبعدة</summary>
              <code dir="ltr">{context.total_review_excluded_item_ids.join(", ")}</code>
            </details>
          </section>
        </section>
      ) : (
        <section className={styles.placeholder}>
          <h2>اختر الوحدة والمستوى</h2>
          <p>ثم ابنِ السياق لرؤية العناصر المعتمدة وروابطها ومصادرها.</p>
        </section>
      )}
    </main>
  );
}

function Metric({ label, value, accent = false }: { label: string; value: number; accent?: boolean }) {
  return <div className={accent ? styles.metricAccent : undefined}><strong>{value}</strong><span>{label}</span></div>;
}

function ContentSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className={styles.contentSection}><h2>{title}</h2><div className={styles.cards}>{children}</div></section>;
}

function IdBadge({ id }: { id: string }) {
  return <code className={styles.idBadge} dir="ltr">{id}</code>;
}

function Relationships({ ids }: { ids: string[] }) {
  if (!ids.length) return null;
  return <p className={styles.relationships}><span>يرتبط بـ</span><code dir="ltr">{ids.join(" · ")}</code></p>;
}

function EmptyState({ text }: { text: string }) {
  return <p className={styles.empty}>{text}</p>;
}

function formatBytes(bytes: number): string {
  return `${new Intl.NumberFormat("en-US").format(bytes)} B`;
}
