"use client";

import type { SessionSummary } from "@/lib/session-summary/contracts";

import styles from "./SessionResult.module.css";

export type SessionResultProps = {
  result: SessionSummary;
  onContinue?: () => void;
  onRetry?: () => void;
  className?: string;
};

export function SessionResult({
  result,
  onContinue,
  onRetry,
  className,
}: SessionResultProps) {
  const rootClassName = className
    ? [styles.result, className].join(" ")
    : styles.result;
  const scoreLabel = ["النتيجة", result.overallScore, "من 100"].join(" ");

  return (
    <section className={rootClassName} dir="rtl" lang="ar" aria-label="نتيجة الجلسة">
      <header className={styles.header}>
        <div className={styles.heading}>
          <p className={styles.eyebrow}>ملخص الجلسة</p>
          <h2>نتيجتك في SpeakScore</h2>
        </div>
        <p className={styles.score}>
          <span className={styles.srOnly}>{scoreLabel}</span>
          <strong aria-hidden="true">{result.overallScore}</strong>
          <span aria-hidden="true">/100</span>
        </p>
      </header>

      <p className={styles.summary} dir="rtl" lang="ar">{result.summaryAr}</p>

      {result.corrections.length > 0 && (
        <section className={styles.section} aria-label="تصحيحات الجلسة">
          <h3>تصحيحات الجلسة</h3>
          <ol className={styles.list}>
            {result.corrections.map((correction, index) => (
              <li key={[correction.original, correction.corrected, index].join("-")}>
                <article className={styles.correctionCard}>
                  <h4><span aria-hidden="true">✦</span>التصحيح {index + 1}</h4>
                  <div className={styles.original}>
                    <span className={styles.itemLabel}>قلت</span>
                    <s className={styles.english} dir="ltr" lang="en">{correction.original}</s>
                  </div>
                  <div className={styles.corrected}>
                    <span className={styles.correctLabel}>
                      <span aria-hidden="true">✓</span>الأفضل
                    </span>
                    <strong className={styles.english} dir="ltr" lang="en">
                      {correction.corrected}
                    </strong>
                  </div>
                  <p className={styles.explanation} dir="rtl" lang="ar">
                    {correction.explanationAr}
                  </p>
                </article>
              </li>
            ))}
          </ol>
        </section>
      )}

      {result.vocabulary.length > 0 && (
        <section className={styles.section} aria-label="مفردات جديدة">
          <h3>مفردات جديدة</h3>
          <ul className={styles.vocabularyList}>
            {result.vocabulary.map((item, index) => (
              <li key={[item.word, index].join("-")}>
                <article className={styles.vocabularyCard}>
                  <h4 className={styles.english} dir="ltr" lang="en">{item.word}</h4>
                  <p dir="rtl" lang="ar">{item.meaningAr}</p>
                  <p className={styles.example} dir="ltr" lang="en">
                    <span className={styles.srOnly}>مثال: </span>{item.example}
                  </p>
                </article>
              </li>
            ))}
          </ul>
        </section>
      )}

      {result.strengths.length > 0 && (
        <section className={styles.strengths} aria-label="نقاط قوتك">
          <h3><span aria-hidden="true">★</span>نقاط قوتك</h3>
          <ul>
            {result.strengths.map((strength, index) => (
              <li key={[strength, index].join("-")} dir="rtl" lang="ar">{strength}</li>
            ))}
          </ul>
        </section>
      )}

      <section className={styles.nextFocus} aria-label="خطوتك الجاية">
        <span>خطوتك الجاية</span>
        <p dir="rtl" lang="ar">{result.nextFocus}</p>
      </section>

      {(onContinue || onRetry) && (
        <div className={styles.actions} aria-label="إجراءات الجلسة">
          {onContinue && (
            <button className={styles.primaryAction} type="button" onClick={onContinue}>
              متابعة
            </button>
          )}
          {onRetry && (
            <button className={styles.secondaryAction} type="button" onClick={onRetry}>
              إعادة المحاولة
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default SessionResult;
