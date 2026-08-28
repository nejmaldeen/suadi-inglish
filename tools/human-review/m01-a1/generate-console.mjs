/**
 * HR-UI-01 — build the offline M01/A1 human-review console.
 *
 *   node tools/human-review/m01-a1/generate-console.mjs            # write in-repo + external copies
 *   node tools/human-review/m01-a1/generate-console.mjs --check    # verify the committed file is current (no writes)
 *   node tools/human-review/m01-a1/generate-console.mjs --no-external
 *
 * The generator reads the legal content and deterministic runtime of THIS branch (via
 * lib/collect-model.mjs), verifies the frozen M01/A1 slice, and inlines the resulting model into a
 * single self-contained HTML file that runs from file:// with no server, network, or dependency.
 */
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  collectReviewModel,
  EXPECTED_SOURCE_SHA,
  REPO_ROOT,
} from "./lib/collect-model.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHELL_PATH = path.join(HERE, "console-shell.html");
const OUTPUT_NAME = "M01-A1-HUMAN-REVIEW-CONSOLE.html";
const IN_REPO_OUTPUT = path.join(HERE, OUTPUT_NAME);
const EXTERNAL_OUTPUT = path.join("C:", "najm", "Saudi-English-human-review", "HR-UI-01", OUTPUT_NAME);
const PLACEHOLDER = "__HR_REVIEW_DATA__";

/** Escape `<` so the JSON payload can never terminate its own <script> block. Reversed by JSON.parse. */
function embedJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export async function buildConsoleHtml() {
  const [shell, model] = await Promise.all([readFile(SHELL_PATH, "utf8"), collectReviewModel()]);
  const occurrences = shell.split(PLACEHOLDER).length - 1;
  if (occurrences !== 1) {
    throw new Error(`console-shell.html must contain exactly one ${PLACEHOLDER} (found ${occurrences}).`);
  }
  const html = shell.replace(PLACEHOLDER, embedJson(model));

  // Self-contained / no-network guarantees, enforced at build time.
  assertOffline(html);

  return { html, model };
}

function assertOffline(html) {
  const forbidden = [
    [/<link\b[^>]*\bhref\s*=\s*["']?https?:/i, "external stylesheet/link"],
    [/<script\b[^>]*\bsrc\s*=/i, "external script"],
    [/<img\b[^>]*\bsrc\s*=\s*["']?https?:/i, "remote image"],
    [/<iframe\b|<embed\b|<object\b/i, "embedded frame/object"],
    [/@import\b/i, "CSS @import"],
    [/url\(\s*["']?https?:/i, "remote CSS url()"],
    [/\bfetch\s*\(/i, "fetch() call"],
    [/\bXMLHttpRequest\b/i, "XMLHttpRequest"],
    [/\bWebSocket\b/i, "WebSocket"],
    [/\bEventSource\b/i, "EventSource"],
    [/navigator\.sendBeacon/i, "sendBeacon"],
    [/\bimport\s*\(/i, "dynamic import()"],
    [/<script\b[^>]*\btype\s*=\s*["']module["']/i, "ES module script"],
    [/speechSynthesis|AudioContext|webkitAudioContext|new\s+Audio\b|getUserMedia|MediaRecorder/i, "audio/mic API"],
    [/googleapis\.com|gstatic\.com|cdn\./i, "CDN host"],
  ];
  for (const [pattern, label] of forbidden) {
    if (pattern.test(html)) {
      throw new Error(`HR-UI-01 offline check failed: generated HTML contains ${label} (${pattern}).`);
    }
  }
}

function verifyHeadSha() {
  try {
    const head = execFileSync("git", ["-C", REPO_ROOT, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    if (head !== EXPECTED_SOURCE_SHA) {
      return `WARNING: repo HEAD is ${head}, but this console is frozen against ${EXPECTED_SOURCE_SHA}.\n` +
        "         Regenerate and re-review, or update EXPECTED_SOURCE_SHA deliberately.";
    }
    return `HEAD matches the frozen source SHA (${EXPECTED_SOURCE_SHA}).`;
  } catch {
    return "Note: git not available; skipped the HEAD/source-SHA cross-check.";
  }
}

async function writeOutputs({ external }) {
  const { html, model } = await buildConsoleHtml();
  await writeFile(IN_REPO_OUTPUT, html, "utf8");
  const written = [path.relative(REPO_ROOT, IN_REPO_OUTPUT)];
  if (external) {
    await mkdir(path.dirname(EXTERNAL_OUTPUT), { recursive: true });
    await writeFile(EXTERNAL_OUTPUT, html, "utf8");
    written.push(EXTERNAL_OUTPUT);
  }
  return { html, model, written };
}

async function checkOnly() {
  const { html } = await buildConsoleHtml();
  let current = "";
  try {
    current = await readFile(IN_REPO_OUTPUT, "utf8");
  } catch {
    throw new Error(`${path.relative(REPO_ROOT, IN_REPO_OUTPUT)} is missing. Run the generator without --check.`);
  }
  if (current !== html) {
    throw new Error(
      `${path.relative(REPO_ROOT, IN_REPO_OUTPUT)} is stale. Re-run:\n` +
      "  node tools/human-review/m01-a1/generate-console.mjs",
    );
  }
  return html.length;
}

const invokedFile = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (invokedFile === import.meta.url) {
  const args = new Set(process.argv.slice(2));
  const run = async () => {
    if (args.has("--check")) {
      const size = await checkOnly();
      process.stdout.write(`OK — committed console is current (${size} bytes).\n`);
      return;
    }
    const { model, written } = await writeOutputs({ external: !args.has("--no-external") });
    process.stdout.write(`${verifyHeadSha()}\n`);
    process.stdout.write(
      `Built the console for ${model.module.id}/${model.level} — ` +
      `${model.review_units.knowledge_items.length} content items + ` +
      `${model.review_units.generated_surfaces.length} experience surfaces + ` +
      `${model.special_attention.length} special-attention questions.\n`,
    );
    written.forEach((file) => process.stdout.write(`  wrote ${file}\n`));
  };
  run().catch((error) => {
    process.stderr.write(`${error.stack ?? error}\n`);
    process.exitCode = 1;
  });
}
