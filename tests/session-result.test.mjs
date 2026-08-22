import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const componentUrl = new URL(
  "../components/session-result/SessionResult.tsx",
  import.meta.url,
);
const stylesUrl = new URL(
  "../components/session-result/SessionResult.module.css",
  import.meta.url,
);

async function loadSessionResult() {
  const source = await readFile(componentUrl, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: "SessionResult.tsx",
    reportDiagnostics: true,
  });
  const errors = (transpiled.diagnostics ?? []).filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
  );
  assert.deepEqual(
    errors.map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")),
    [],
  );

  const styleNames = new Proxy({}, {
    get: (_target, property) => typeof property === "string" ? property : undefined,
  });
  const localRequire = (specifier) => {
    if (specifier.endsWith(".module.css")) {
      return { __esModule: true, default: styleNames };
    }
    return require(specifier);
  };
  const module = { exports: {} };
  const evaluate = new Function("require", "module", "exports", transpiled.outputText);
  evaluate(localRequire, module, module.exports);
  return module.exports.SessionResult;
}

const SessionResult = await loadSessionResult();

function validResult(overrides = {}) {
  return {
    schemaVersion: "1",
    overallScore: 84,
    summaryAr: "تواصلت بوضوح وطورت الجملة في المحاولة الثانية.",
    corrections: [{
      original: "I want flat white.",
      corrected: "I would like a flat white, please.",
      explanationAr: "استخدم الصياغة المهذبة عند الطلب.",
    }],
    vocabulary: [{
      word: "order",
      meaningAr: "يطلب",
      example: "I would like to order a coffee.",
    }],
    strengths: ["وصلت فكرتك بوضوح."],
    nextFocus: "تدرّب على استخدام أدوات التنكير.",
    ...overrides,
  };
}

function renderResult(result = validResult(), callbacks = true) {
  return renderToStaticMarkup(
    React.createElement(SessionResult, {
      result,
      ...(callbacks ? { onContinue() {}, onRetry() {} } : {}),
    }),
  );
}

test("SessionResult renders all result fields and optional actions", () => {
  const html = renderResult();

  assert.match(html, />84<\/strong>/);
  assert.match(html, /تواصلت بوضوح وطورت الجملة في المحاولة الثانية/);
  assert.match(html, /I want flat white/);
  assert.match(html, /I would like a flat white, please/);
  assert.match(html, /استخدم الصياغة المهذبة عند الطلب/);
  assert.match(html, />order<\/h4>/);
  assert.match(html, /يطلب/);
  assert.match(html, /I would like to order a coffee/);
  assert.match(html, /وصلت فكرتك بوضوح/);
  assert.match(html, /تدرّب على استخدام أدوات التنكير/);
  assert.match(html, /<button[^>]*type="button"[^>]*>متابعة<\/button>/);
  assert.match(html, /<button[^>]*type="button"[^>]*>إعادة المحاولة<\/button>/);
});

test("SessionResult omits empty list sections and optional actions", () => {
  const html = renderResult(validResult({
    corrections: [],
    vocabulary: [],
    strengths: [],
  }), false);

  assert.doesNotMatch(html, /تصحيحات الجلسة/);
  assert.doesNotMatch(html, /مفردات جديدة/);
  assert.doesNotMatch(html, /نقاط قوتك/);
  assert.doesNotMatch(html, /إجراءات الجلسة/);
  assert.doesNotMatch(html, /<button/);
  assert.match(html, /تدرّب على استخدام أدوات التنكير/);
});

test("SessionResult keeps Arabic RTL and English phrases LTR with semantic correction markup", () => {
  const html = renderResult();

  assert.match(html, /<section[^>]*dir="rtl"[^>]*lang="ar"[^>]*aria-label="نتيجة الجلسة"/);
  assert.match(html, /<p[^>]*dir="rtl"[^>]*lang="ar"[^>]*>تواصلت بوضوح/);
  assert.match(html, /<s[^>]*dir="ltr"[^>]*lang="en"[^>]*>I want flat white.<\/s>/);
  assert.match(html, /<strong[^>]*dir="ltr"[^>]*lang="en"[^>]*>I would like a flat white, please.<\/strong>/);
  assert.match(html, /<h4[^>]*dir="ltr"[^>]*lang="en"[^>]*>order<\/h4>/);
  assert.match(html, /<p[^>]*dir="ltr"[^>]*lang="en"[^>]*>.*I would like to order a coffee.<\/p>/);
});

test("SessionResult styles expose keyboard focus and reduced-motion handling", async () => {
  const css = await readFile(stylesUrl, "utf8");

  assert.match(css, /\.actions button:focus-visible/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /@media \(forced-colors: active\)/);
});
