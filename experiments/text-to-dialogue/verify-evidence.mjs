import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

function parseEvidenceDirectory(argv) {
  const index = argv.indexOf("--evidence-dir");
  if (index === -1 || !argv[index + 1]) {
    throw new Error("Usage: node verify-evidence.mjs --evidence-dir <directory>");
  }
  return resolve(argv[index + 1]);
}

async function loadVariant(directory, variant) {
  const metadataPath = resolve(directory, `EXP-02-${variant}.json`);
  const metadata = JSON.parse(await readFile(metadataPath, "utf8"));
  const audio = await readFile(resolve(directory, metadata.audio.file));
  const actualSha256 = createHash("sha256").update(audio).digest("hex");
  const errors = [];
  if (metadata.model !== "eleven_v3") errors.push("model is not eleven_v3");
  if (metadata.audio.bytes !== audio.length) errors.push("byte size mismatch");
  if (metadata.audio.sha256 !== actualSha256) errors.push("SHA-256 mismatch");
  if (!metadata.audio.mp3?.completeFrameStream) errors.push("MP3 frame stream is incomplete");
  if (metadata.audio.durationSeconds < 20 || metadata.audio.durationSeconds > 35) {
    errors.push(`duration ${metadata.audio.durationSeconds}s is outside 20–35s`);
  }
  if (metadata.usage.inputCharacters > metadata.usage.documentedSafeRequestLimit) {
    errors.push("request exceeds documented safe character limit");
  }
  if (new Set(metadata.voices.map((voice) => voice.voiceId)).size !== 2) {
    errors.push("voices are not distinct");
  }
  return { variant, metadata, actualSha256, errors };
}

async function main() {
  const directory = parseEvidenceDirectory(process.argv.slice(2));
  const variants = await Promise.all([loadVariant(directory, "A"), loadVariant(directory, "B")]);
  const errors = variants.flatMap((item) => item.errors.map((error) => `${item.variant}: ${error}`));
  if (variants[0].actualSha256 === variants[1].actualSha256) {
    errors.push("A and B have identical SHA-256 values");
  }
  const combinedCharacters = variants.reduce((sum, item) => sum + item.metadata.usage.inputCharacters, 0);
  if (combinedCharacters > 2_000) {
    errors.push(`combined dialogue text is ${combinedCharacters} characters; safe documented limit is 2,000`);
  }
  const result = {
    passed: errors.length === 0,
    combinedCharacters,
    documentedSafeLimit: 2_000,
    variants: variants.map(({ variant, metadata, actualSha256 }) => ({
      variant,
      durationSeconds: metadata.audio.durationSeconds,
      bytes: metadata.audio.bytes,
      sha256: actualSha256,
      generationMs: metadata.generation.elapsedMs,
      inputCharacters: metadata.usage.inputCharacters
    })),
    errors
  };
  console.log(JSON.stringify(result, null, 2));
  if (errors.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`EXP-02 verification: ${error.message}`);
  process.exitCode = 1;
});
