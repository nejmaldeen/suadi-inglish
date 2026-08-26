import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const MODULE_IDS = ["M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08"];
const LEVELS = ["A1", "A2", "B1"];
const COLLECTIONS = [
  ["vocabulary", "vocabulary.json", "الكلمات"],
  ["phrases", "phrases.json", "العبارات"],
  ["dialogues", "dialogues.json", "الحوارات"],
  ["common_errors", "common-errors.json", "الأخطاء الشائعة"],
  ["pronunciation", "pronunciation.json", "تدريبات النطق"],
  ["expressions", "idioms-proverbs.json", "التعبيرات المعتمدة"],
];

export async function buildFishKnowledgeExport(repositoryRoot) {
  const packDirectory = path.join(repositoryRoot, "knowledge", "domain-packs", "english-foundations-v1");
  const manifest = await readJson(path.join(packDirectory, "manifest.json"));
  const collections = Object.fromEntries(
    await Promise.all(COLLECTIONS.map(async ([key, file]) => [key, await readJson(path.join(packDirectory, file))])),
  );
  const knownSourceIds = new Set(manifest.source_registry.map((source) => source.id));
  const allItems = COLLECTIONS.flatMap(([key]) => collections[key]);
  const approvedItems = allItems.filter(isApproved);
  const excludedItems = allItems.filter((item) => !isApproved(item));

  validateSourcePack(allItems, approvedItems, excludedItems, knownSourceIds);

  const files = MODULE_IDS.map((moduleId) => {
    const moduleInfo = manifest.modules.find((module) => module.id === moduleId);
    if (!moduleInfo) throw new Error(`Missing module metadata for ${moduleId}.`);
    const moduleItems = approvedItems.filter((item) => item.module === moduleId);
    const fileName = `${moduleId}-${moduleInfo.slug}.md`;
    const content = renderModuleMarkdown(manifest, moduleInfo, collections);
    const bytes = Buffer.from(content, "utf8");
    return {
      module_id: moduleId,
      file: fileName,
      item_count: moduleItems.length,
      size_bytes: bytes.byteLength,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      content,
    };
  });

  const sourceSnapshotDate = manifest.source_registry
    .map((source) => source.accessed_at)
    .sort()
    .at(-1);
  const exportManifest = {
    export_id: "fish-knowledge-english-foundations-v1",
    format: "fish-knowledge-base-markdown",
    source_pack: {
      id: manifest.id,
      version: manifest.version,
      stage: manifest.stage,
      source_snapshot_date: sourceSnapshotDate,
    },
    generated_by: "scripts/export-fish-knowledge.mjs",
    total_item_count: approvedItems.length,
    excluded_review_count: excludedItems.length,
    files: files.map((file) => ({
      module_id: file.module_id,
      file: file.file,
      item_count: file.item_count,
      size_bytes: file.size_bytes,
      sha256: file.sha256,
    })),
  };

  return { files, manifest: exportManifest };
}

export async function writeFishKnowledgeExport(repositoryRoot) {
  const outputDirectory = path.join(repositoryRoot, "knowledge", "exports", "fish", "english-foundations-v1");
  const generated = await buildFishKnowledgeExport(repositoryRoot);
  await mkdir(outputDirectory, { recursive: true });
  for (const file of generated.files) {
    await writeFile(path.join(outputDirectory, file.file), file.content, "utf8");
  }
  await writeFile(path.join(outputDirectory, "manifest.json"), `${JSON.stringify(generated.manifest, null, 2)}\n`, "utf8");
  return generated;
}

function renderModuleMarkdown(manifest, moduleInfo, collections) {
  const lines = [
    `# ${moduleInfo.id} — ${moduleInfo.title_ar}`,
    "",
    `> Generated deterministically from \`${manifest.id}\` v${manifest.version}. Local knowledge export only.`,
    "",
  ];

  for (const level of LEVELS) {
    lines.push(`## ${level}`, "");
    for (const [key, , title] of COLLECTIONS) {
      lines.push(`### ${title}`, "");
      const items = collections[key].filter(
        (item) => item.module === moduleInfo.id && item.cefr_level === level && isApproved(item),
      );
      if (items.length === 0) {
        lines.push("_لا توجد عناصر معتمدة في هذا القسم._", "");
        continue;
      }
      for (const item of items) lines.push(...renderItem(item));
    }
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

function renderItem(item) {
  const lines = [
    `#### \`${item.id}\``,
    "",
    `- **id:** \`${item.id}\``,
    `- **source_ids:** ${item.source_ids.map((id) => `\`${id}\``).join(", ")}`,
  ];
  for (const [key, value] of Object.entries(item)) {
    if (["id", "source_ids", "module", "cefr_level", "needs_native_review", "native_review_note", "runtime_status"].includes(key)) continue;
    lines.push(...renderField(key, value));
  }
  lines.push("");
  return lines;
}

function renderField(key, value) {
  if (value === null) return [`- **${key}:** null`];
  if (Array.isArray(value)) {
    if (value.length === 0) return [`- **${key}:** —`];
    if (value.every((entry) => typeof entry !== "object")) {
      return [`- **${key}:** ${value.map(formatScalar).join(" · ")}`];
    }
    const lines = [`- **${key}:**`];
    value.forEach((entry, index) => {
      lines.push(`  - **${index + 1}**`);
      for (const [nestedKey, nestedValue] of Object.entries(entry)) {
        lines.push(`    - **${nestedKey}:** ${formatScalar(nestedValue)}`);
      }
    });
    return lines;
  }
  return [`- **${key}:** ${formatScalar(value)}`];
}

function formatScalar(value) {
  return String(value).replaceAll("\r", " ").replaceAll("\n", " ").replaceAll("|", "\\|");
}

function isApproved(item) {
  return item.runtime_status !== "review_required" && item.review_required !== true && item.needs_native_review !== true;
}

function validateSourcePack(allItems, approvedItems, excludedItems, knownSourceIds) {
  // EXP-08A: the pack identity is still exactly 384 items, but the review-required set is a
  // floor rather than a fixed number. A stage that honestly escalates an item to human review
  // must not break the export, so only the retained minimum of 19 is enforced here.
  const MINIMUM_REVIEW_REQUIRED = 19;
  if (allItems.length !== 384) {
    throw new Error(`Expected 384 total items, found ${allItems.length}.`);
  }
  if (excludedItems.length < MINIMUM_REVIEW_REQUIRED) {
    throw new Error(`Expected at least ${MINIMUM_REVIEW_REQUIRED} review-required items, found ${excludedItems.length}.`);
  }
  if (approvedItems.length + excludedItems.length !== allItems.length) {
    throw new Error("Approved and review-required items must account for every item.");
  }
  const ids = new Set();
  for (const item of allItems) {
    if (ids.has(item.id)) throw new Error(`Duplicate item id: ${item.id}`);
    ids.add(item.id);
    if (!Array.isArray(item.source_ids) || item.source_ids.length === 0) throw new Error(`Missing source_ids on ${item.id}.`);
    if (item.source_ids.some((sourceId) => !knownSourceIds.has(sourceId))) throw new Error(`Unknown source id on ${item.id}.`);
  }
}

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

const invokedFile = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (invokedFile === import.meta.url) {
  const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
  const repositoryRoot = path.resolve(scriptDirectory, "..");
  const generated = await writeFishKnowledgeExport(repositoryRoot);
  process.stdout.write(`Generated ${generated.files.length} files with ${generated.manifest.total_item_count} approved items.\n`);
}
