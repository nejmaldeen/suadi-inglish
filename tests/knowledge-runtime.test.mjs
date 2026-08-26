import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { buildFishKnowledgeExport } from "../scripts/export-fish-knowledge.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packDirectory = path.join(repositoryRoot, "knowledge", "domain-packs", "english-foundations-v1");
const exportDirectory = path.join(repositoryRoot, "knowledge", "exports", "fish", "english-foundations-v1");
const collectionFiles = [
  "vocabulary.json",
  "phrases.json",
  "dialogues.json",
  "common-errors.json",
  "pronunciation.json",
  "idioms-proverbs.json",
];

const manifest = await readJson(path.join(packDirectory, "manifest.json"));
const collections = await Promise.all(collectionFiles.map((file) => readJson(path.join(packDirectory, file))));
const allItems = collections.flat();
const approvedItems = allItems.filter(isApproved);
const excludedItems = allItems.filter((item) => !isApproved(item));

function isApproved(item) {
  return item.runtime_status !== "review_required" && item.review_required !== true && item.needs_native_review !== true;
}

function contextFor(moduleId, cefrLevel) {
  const selected = approvedItems.filter((item) => item.module === moduleId && item.cefr_level === cefrLevel);
  return JSON.stringify(selected.map((item) => item.id));
}

// EXP-08A: the review-required set is a floor of 19, not a fixed 19, so a stage that honestly
// escalates an item to human review does not break the runtime contract. What must hold is that
// the pack is still exactly 384 items and that approved and withheld items account for all of
// them.
const MINIMUM_REVIEW_REQUIRED = 19;

test("the runtime source pack has 384 legal items and withholds at least the retained 19", () => {
  assert.equal(allItems.length, 384);
  assert.ok(
    excludedItems.length >= MINIMUM_REVIEW_REQUIRED,
    `expected at least ${MINIMUM_REVIEW_REQUIRED} review-required items, got ${excludedItems.length}`,
  );
  assert.equal(approvedItems.length + excludedItems.length, allItems.length);
  assert.equal(new Set(allItems.map((item) => item.id)).size, 384);
});

test("every M01-M08 and A1-A2-B1 context is deterministic, approved, and relationally valid", () => {
  const itemIds = new Set(allItems.map((item) => item.id));
  const sourceIds = new Set(manifest.source_registry.map((source) => source.id));
  for (const moduleId of manifest.modules.map((module) => module.id)) {
    for (const level of ["A1", "A2", "B1"]) {
      assert.equal(contextFor(moduleId, level), contextFor(moduleId, level));
      const selected = approvedItems.filter((item) => item.module === moduleId && item.cefr_level === level);
      assert.ok(selected.length > 0, `${moduleId}/${level} must not be empty`);
      for (const item of selected) {
        assert.equal(isApproved(item), true);
        assert.ok(item.source_ids.every((sourceId) => sourceIds.has(sourceId)), `${item.id} has valid sources`);
        assert.ok((item.target_item_ids ?? []).every((targetId) => itemIds.has(targetId)), `${item.id} has valid relationships`);
      }
    }
  }
});

test("Fish Knowledge export contains eight UTF-8 Markdown files under 1 MB and exactly the approved IDs", async () => {
  const diskFiles = (await readdir(exportDirectory)).filter((file) => file.endsWith(".md")).sort();
  assert.equal(diskFiles.length, 8);

  const exportedIds = [];
  for (const file of diskFiles) {
    const bytes = await readFile(path.join(exportDirectory, file));
    assert.ok(bytes.byteLength < 1_000_000, `${file} must be smaller than 1 MB`);
    const markdown = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    assert.match(markdown, /^# M0[1-8] — /);
    assert.match(markdown, /## A1/);
    assert.match(markdown, /## A2/);
    assert.match(markdown, /## B1/);
    exportedIds.push(...[...markdown.matchAll(/^#### `([^`]+)`$/gm)].map((match) => match[1]));
  }

  assert.equal(exportedIds.length, approvedItems.length);
  assert.equal(new Set(exportedIds).size, approvedItems.length);
  assert.deepEqual(new Set(exportedIds), new Set(approvedItems.map((item) => item.id)));
  assert.ok(excludedItems.every((item) => !exportedIds.includes(item.id)));
});

test("the export preserves every approved id and source_ids and omits every review-required id", async () => {
  const combined = (await Promise.all(
    (await readdir(exportDirectory)).filter((file) => file.endsWith(".md")).map((file) => readFile(path.join(exportDirectory, file), "utf8")),
  )).join("\n");

  for (const item of approvedItems) {
    assert.match(combined, new RegExp("^#### `" + escapeRegex(item.id) + "`$", "m"));
    for (const sourceId of item.source_ids) assert.match(combined, new RegExp("`" + escapeRegex(sourceId) + "`"));
  }
  for (const item of excludedItems) assert.doesNotMatch(combined, new RegExp("^#### `" + escapeRegex(item.id) + "`$", "m"));
});

test("the committed canonical export and manifest match deterministic regeneration across Git line endings", async () => {
  const first = await buildFishKnowledgeExport(repositoryRoot);
  const second = await buildFishKnowledgeExport(repositoryRoot);
  assert.deepEqual(first, second);
  assert.equal(first.files.length, 8);
  assert.equal(first.manifest.total_item_count, approvedItems.length);
  assert.equal(first.manifest.excluded_review_count, excludedItems.length);
  assert.ok(first.manifest.excluded_review_count >= MINIMUM_REVIEW_REQUIRED);
  assert.equal(first.manifest.total_item_count + first.manifest.excluded_review_count, 384);

  const diskManifest = await readJson(path.join(exportDirectory, "manifest.json"));
  assert.deepEqual(diskManifest, first.manifest);
  for (const generated of first.files) {
    const diskBytes = await readFile(path.join(exportDirectory, generated.file));
    const canonicalBytes = Buffer.from(diskBytes.toString("utf8").replaceAll("\r\n", "\n"), "utf8");
    assert.equal(canonicalBytes.toString("utf8"), generated.content);
    assert.equal(canonicalBytes.byteLength, generated.size_bytes);
    assert.equal(createHash("sha256").update(canonicalBytes).digest("hex"), generated.sha256);
  }
});

test("EXP-06B integration is local-only and the lab exposes no upload action", async () => {
  const files = [
    "scripts/export-fish-knowledge.mjs",
    "lib/knowledge/runtime.ts",
    "app/api/knowledge/lesson-context/route.ts",
    "app/exp-06b/page.tsx",
    "app/exp-06b/runtime-lab.tsx",
  ];
  const source = (await Promise.all(files.map((file) => readFile(path.join(repositoryRoot, file), "utf8")))).join("\n");
  assert.doesNotMatch(source, /knowledge-sources|@fishaudio\/agent-client|api\.fish|preview call/i);
  assert.doesNotMatch(source, /fetch\s*\(\s*["']https?:/i);
  assert.doesNotMatch(source, /type=["']file|new FormData|publishAgent|attachToAgent/i);
  assert.match(source, /Ready locally — Not uploaded/);
});

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
