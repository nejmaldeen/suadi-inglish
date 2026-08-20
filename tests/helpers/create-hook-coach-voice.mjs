import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  HOOK_COACH_VOICE_DESCRIPTION,
  HOOK_COACH_VOICE_DESIGN,
  getVoiceScript,
} from "../../lib/voice/scripts.ts";

const [outputFile = "docs/handoffs/evidence/WS-01.2/e3-voice.json"] = process.argv.slice(2);
const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
assert.ok(apiKey, "ELEVENLABS_API_KEY is required in the server environment");

const previewScript = getVoiceScript("hook-coach-v1-flash");
assert.ok(previewScript);

async function elevenLabsJson(url, body) {
  const startedAt = performance.now();
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const providerStatus =
      typeof errorBody?.detail?.status === "string" ? errorBody.detail.status : "unknown";
    throw new Error(`ElevenLabs returned HTTP ${response.status} (${providerStatus})`);
  }
  return {
    body: await response.json(),
    elapsedMs: Math.round(performance.now() - startedAt),
  };
}

const design = await elevenLabsJson(
  "https://api.elevenlabs.io/v1/text-to-voice/design?output_format=mp3_44100_128",
  {
    voice_description: HOOK_COACH_VOICE_DESCRIPTION,
    model_id: HOOK_COACH_VOICE_DESIGN.modelId,
    text: previewScript.text,
    auto_generate_text: false,
    seed: HOOK_COACH_VOICE_DESIGN.seed,
  },
);

assert.ok(Array.isArray(design.body.previews));
assert.ok(design.body.previews.length > 0);
const selectedPreview = design.body.previews[0];
assert.equal(typeof selectedPreview.generated_voice_id, "string");

const created = await elevenLabsJson("https://api.elevenlabs.io/v1/text-to-voice", {
  voice_name: "Sawalif Hook Coach WS-01.2",
  voice_description: HOOK_COACH_VOICE_DESCRIPTION,
  generated_voice_id: selectedPreview.generated_voice_id,
  labels: {
    gender: "male",
    age: "young adult",
    accent: "Saudi Arabic / General American English",
    use_case: "social media hook",
  },
});

assert.equal(typeof created.body.voice_id, "string");
const safeMetadata = {
  source: "elevenlabs",
  voiceId: created.body.voice_id,
  voiceName: created.body.name ?? "Sawalif Hook Coach WS-01.2",
  voiceDescription: HOOK_COACH_VOICE_DESCRIPTION,
  design: HOOK_COACH_VOICE_DESIGN,
  previewCandidatesReturned: design.body.previews.length,
  selectedPreviewIndex: 0,
  designElapsedMs: design.elapsedMs,
  createElapsedMs: created.elapsedMs,
};

const safeOutputFile = path.resolve(outputFile);
await mkdir(path.dirname(safeOutputFile), { recursive: true });
await writeFile(safeOutputFile, `${JSON.stringify(safeMetadata, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ ...safeMetadata, outputFile: safeOutputFile }, null, 2));
