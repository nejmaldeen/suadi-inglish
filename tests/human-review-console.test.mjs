/**
 * HR-UI-01 — static + pure checks for the offline M01/A1 human-review console.
 *
 * No new dependency, no browser automation: this drives the generator's pure builder and asserts
 * on the model and the emitted HTML string. The full DOM journey is covered separately by
 * tools/human-review/m01-a1/lib/browser-smoke.mjs (needs a local Chrome, not part of `npm test`).
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { buildConsoleHtml } from "../tools/human-review/m01-a1/generate-console.mjs";
import {
  collectReviewModel,
  CONSOLE_VERSION,
  DECISION_MAPPING,
  EXPECTED_CLOSURE_IDS,
  EXPECTED_PLAN_ID,
  EXPECTED_SOURCE_SHA,
  EXPECTED_SPOKEN_OUTPUTS,
} from "../tools/human-review/m01-a1/lib/collect-model.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TOOL_DIR = path.join(ROOT, "tools", "human-review", "m01-a1");
const COMMITTED_HTML = path.join(TOOL_DIR, "M01-A1-HUMAN-REVIEW-CONSOLE.html");

const modelPromise = collectReviewModel();
const builtPromise = buildConsoleHtml();

function embeddedModel(html) {
  const match = html.match(/<script type="application\/json" id="hr-review-data">([\s\S]*?)<\/script>/);
  assert.ok(match, "embedded review-data script block is present");
  return JSON.parse(match[1].replace(/\\u003c/g, "<"));
}

test("the console is frozen to the exact brief source SHA and console version", async () => {
  const model = await modelPromise;
  assert.equal(model.source_sha, EXPECTED_SOURCE_SHA);
  assert.equal(model.source_sha, "9325f1ff4a80bc3b134005967ee055c7db6b00ee");
  assert.equal(model.source_branch, "int/p03-grounded-dynamic-tts-bridge");
  assert.equal(model.console_version, CONSOLE_VERSION);
  assert.equal(model.plan_id, EXPECTED_PLAN_ID);
  assert.equal(model.grounding_id, `grounding-${EXPECTED_PLAN_ID}`);
  assert.equal(model.session_seed, "M01-A1-default");
});

test("closure is exactly the 17 brief KnowledgeItems with no drift", async () => {
  const model = await modelPromise;
  assert.equal(model.closure.actual_count, 17);
  assert.equal(model.closure.drift_from_brief, "none");
  assert.deepEqual([...model.closure.ids].sort(), [...EXPECTED_CLOSURE_IDS].sort());
  assert.deepEqual(model.closure.supporting_review_ids, []);
  assert.equal(model.closure.counts.total, 17);
  assert.equal(model.review_units.knowledge_items.length, 17);
});

test("the six spoken outputs are taken verbatim from the seeded runtime session", async () => {
  const model = await modelPromise;
  assert.deepEqual(model.runtime_checks.six_spoken_outputs, EXPECTED_SPOKEN_OUTPUTS);
  assert.deepEqual(
    model.experience.spoken_outputs.map((s) => s.text),
    EXPECTED_SPOKEN_OUTPUTS,
  );
  assert.equal(model.experience.spoken_outputs[5].session_state, "completed");
  assert.equal(model.experience.spoken_outputs[5].follow_up_shown, null);
});

test("there are exactly 14 generated review surfaces (6 spoken + 4 follow-up + 2 correction + 2 pronunciation)", async () => {
  const model = await modelPromise;
  const s = model.experience;
  assert.equal(s.spoken_outputs.length, 6);
  assert.equal(s.follow_ups.length, 4);
  assert.equal(s.correction_surfaces.length, 2);
  assert.equal(s.pronunciation_surfaces.length, 2);
  assert.equal(model.review_units.generated_surfaces.length, 14);
  assert.equal(model.review_units.total, 31);
  assert.equal(model.runtime_checks.generated_surface_count, 14);
});

test("exactly one follow-up carries the literal double question mark, shown un-corrected", async () => {
  const model = await modelPromise;
  const doubled = model.experience.follow_ups.filter((f) => f.ends_with_double_question_mark);
  assert.equal(doubled.length, 1);
  assert.equal(doubled[0].quoted_turn, "Nice to meet you, Faisal. Where are you from?");
  assert.ok(doubled[0].text.endsWith('from?"?'));
});

test("every review unit has a stable, unique technical key", async () => {
  const model = await modelPromise;
  const units = [...model.review_units.knowledge_items, ...model.review_units.generated_surfaces];
  assert.equal(units.length, 31);
  const keys = units.map((u) => u.key);
  const techs = units.map((u) => u.technical_key);
  assert.equal(new Set(keys).size, 31, "review_unit keys are unique");
  assert.equal(new Set(techs).size, 31, "technical keys are unique");
  units.forEach((u) => {
    assert.match(u.key, /^(KI|SURF)-/, `${u.key} looks like a review-unit key`);
    assert.ok(u.technical_key && typeof u.technical_key === "string");
  });
});

test("no review decision is pre-filled anywhere in the model or the shipped HTML", async () => {
  const model = await modelPromise;
  const { html } = await builtPromise;
  const walk = (node) => {
    if (Array.isArray(node)) return node.some(walk);
    if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        if ((k === "decision" || k === "review_decision" || k === "surface_review_decision") && v != null) return true;
        if (walk(v)) return true;
      }
    }
    return false;
  };
  assert.equal(walk(model), false, "model carries no decision value");
  assert.equal(model.overall_slice_decision === undefined || model.overall_slice_decision === null, true);
  // The HTML must not seed decisions either: fresh state is null, and buttons bind aria-pressed dynamically.
  assert.match(html, /decision:\s*null,\s*rewrite:\s*"",\s*why:\s*"",\s*note:\s*"",\s*subq:\s*\{\}/);
  assert.match(html, /"aria-pressed":\s*u\.decision === d \? "true" : "false"/);
  assert.doesNotMatch(html, /<button[^>]*aria-pressed=["']true["']/i);
  assert.doesNotMatch(html, /"decision"\s*:\s*"(SIGNED_OFF|NEEDS_EDIT|BLOCKED)"/);
});

test("decision mapping is Looks good -> SIGNED_OFF, Needs change -> NEEDS_EDIT, Do not use -> BLOCKED", async () => {
  const model = await modelPromise;
  const { html } = await builtPromise;
  assert.deepEqual(model.decision_mapping, {
    "Looks good": "SIGNED_OFF",
    "Needs change": "NEEDS_EDIT",
    "Do not use": "BLOCKED",
  });
  assert.deepEqual(DECISION_MAPPING, model.decision_mapping);
  assert.match(html, /DECISION_LABEL\s*=\s*\{\s*SIGNED_OFF:\s*"Looks good",\s*NEEDS_EDIT:\s*"Needs change",\s*BLOCKED:\s*"Do not use"/);
});

test("the shipped console enforces rewrite for NEEDS_EDIT and a note for BLOCKED", async () => {
  const { html } = await builtPromise;
  assert.match(html, /if \(u\.decision === "NEEDS_EDIT"\) return \(u\.rewrite \|\| ""\)\.trim\(\)\.length > 0;/);
  assert.match(html, /if \(u\.decision === "BLOCKED"\) return \(u\.note \|\| ""\)\.trim\(\)\.length > 0;/);
});

test("the shipped console blocks finishing until name, all 31 units, special answers and the overall decision are set", async () => {
  const { html } = await builtPromise;
  assert.match(html, /if \(!state\.reviewer\.name\.trim\(\)\) b\.push/);
  assert.match(html, /if \(c\.done < c\.total\) b\.push/);
  assert.match(html, /var sp = specialComplete\(\);/);
  assert.match(html, /if \(!state\.overall_slice_decision\) b\.push/);
  assert.match(html, /document\.getElementById\("btn-export-json"\)\.disabled = !ok;/);
});

test("special attention keeps the brief's questions and stays opinion-neutral", async () => {
  const model = await modelPromise;
  const keys = model.special_attention.map((q) => q.key);
  ["Q1-DIALOGUE-LOGIC", "Q2-AFTERNOON-EVENING-AR", "Q3-PRONUNCIATION-FRAMING", "Q4-FOLLOWUP-DOUBLE-QUESTION-MARK"]
    .forEach((k) => assert.ok(keys.includes(k), `${k} present`));
  const q2 = model.special_attention.find((q) => q.key === "Q2-AFTERNOON-EVENING-AR");
  assert.ok(q2.options.includes("Not qualified to judge Arabic"));
  // no decision is pre-selected
  model.special_attention.forEach((q) => {
    assert.equal("choice" in q, false);
    assert.equal("selected" in q, false);
  });
});

test("export payload keeps the technical IDs needed to link decisions back to the repo", async () => {
  const { html } = await builtPromise;
  assert.match(html, /review_unit_key:\s*u\.key/);
  assert.match(html, /technical_key:\s*u\.technical_key/);
  assert.match(html, /source_sha:\s*DATA\.source_sha/);
  assert.match(html, /plan_id:\s*DATA\.plan_id/);
  assert.match(html, /grounding_id:\s*DATA\.grounding_id/);
  assert.match(html, /"M01-A1-HUMAN-REVIEW-RESULTS\.json"/);
});

test("Arabic content is tagged RTL and English is not", async () => {
  const { html } = await builtPromise;
  assert.match(html, /class:\s*"ar",\s*lang:\s*"ar",\s*dir:\s*"rtl"/);
  assert.match(html, /direction:\s*rtl;\s*text-align:\s*right/);
  assert.match(html, /<html lang="en">/);
  // the fixed reviewer-facing chrome stays English
  assert.match(html, /You are reviewing the learner experience, not the code\./);
});

test("the file is self-contained: no network, no CDN, no external assets, no ES module", async () => {
  const { html } = await builtPromise;
  const banned = [
    [/<link\b[^>]*\bhref\s*=\s*["']?https?:/i, "external stylesheet"],
    [/<script\b[^>]*\bsrc\s*=/i, "external script"],
    [/<img\b[^>]*\bsrc\s*=\s*["']?https?:/i, "remote image"],
    [/<iframe\b|<embed\b|<object\b/i, "embedded frame"],
    [/@import/i, "css @import"],
    [/url\(\s*["']?https?:/i, "remote css url()"],
    [/\bfetch\s*\(/i, "fetch()"],
    [/XMLHttpRequest|WebSocket|EventSource|sendBeacon/i, "network client"],
    [/\bimport\s*\(/i, "dynamic import()"],
    [/type\s*=\s*["']module["']/i, "es module script"],
    [/googleapis|gstatic|cdnjs|unpkg|jsdelivr|cdn\./i, "CDN host"],
    [/@font-face/i, "web font"],
  ];
  for (const [re, label] of banned) {
    assert.doesNotMatch(html, re, `must not contain ${label}`);
  }
});

test("the file carries no audio, speech, microphone or provider code", async () => {
  const { html } = await builtPromise;
  assert.doesNotMatch(html, /speechSynthesis|SpeechSynthesisUtterance|AudioContext|webkitAudioContext|new\s+Audio\b/i);
  assert.doesNotMatch(html, /getUserMedia|MediaRecorder|navigator\.mediaDevices/i);
  assert.doesNotMatch(html, /ElevenLabs|elevenlabs|api\.fish|fishaudio|Fish TTS|Gemini|OpenAI/i);
  assert.match(html, /Actual product voice rendering will be reviewed separately\.|reviewed in a separate live-audio step\./);
});

test("the generator and collector never write to product, runtime, or content paths", async () => {
  const files = ["generate-console.mjs", "lib/collect-model.mjs", "console-shell.html"];
  for (const rel of files) {
    const src = await readFile(path.join(TOOL_DIR, rel), "utf8");
    assert.doesNotMatch(src, /writeFile[\s\S]{0,80}(["'`])(?:\.\.\/)*(app|lib|knowledge|worker|db|drizzle)\//,
      `${rel} must not write into product directories`);
  }
  const collector = await readFile(path.join(TOOL_DIR, "lib", "collect-model.mjs"), "utf8");
  assert.doesNotMatch(collector, /\bwriteFile\b|\bmkdir\b|\brm\b|\bunlink\b/, "collector is read-only");
  assert.doesNotMatch(collector, /live_tutor_review_status\s*=|runtime_status\s*=/, "collector never mutates governance fields");
});

test("the committed console file is exactly what the generator produces now", async () => {
  const { html } = await builtPromise;
  const committed = await readFile(COMMITTED_HTML, "utf8");
  assert.equal(committed, html, "run: node tools/human-review/m01-a1/generate-console.mjs");
});

test("the embedded model round-trips and matches a fresh collection", async () => {
  const { html } = await builtPromise;
  const model = await modelPromise;
  const embedded = embeddedModel(html);
  assert.deepEqual(embedded, JSON.parse(JSON.stringify(model)));
  assert.equal(html.includes("__HR_REVIEW_DATA__"), false, "placeholder was replaced");
});

test("the HTML runs under file:// assumptions: classic script, no absolute asset paths", async () => {
  const { html } = await builtPromise;
  assert.match(html, /<!doctype html>/i);
  assert.doesNotMatch(html, /<(?:script|link|img)\b[^>]*\b(?:src|href)\s*=\s*["']\/[^/]/i, "no root-absolute asset paths");
  assert.match(html, /localStorage/); // resume support present
  assert.match(html, /try \{[\s\S]*?localStorage[\s\S]*?\} catch/); // guarded for private mode / file://
});
