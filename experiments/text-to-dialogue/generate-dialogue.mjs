import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ENDPOINT = "https://api.elevenlabs.io/v1/text-to-dialogue";
const REQUIRED_MODEL = "eleven_v3";
const SAFE_REQUEST_CHARACTER_LIMIT = 2_000;
const MAX_PAID_GENERATIONS = 2;
const MAX_TOTAL_ATTEMPTS = 4;
const DEFAULT_OUTPUT_FORMAT = "mp3_44100_128";
const ESTIMATED_USD_PER_1K_CHARACTERS = 0.1;

// Every tag below appears verbatim in ElevenLabs' official Eleven v3 prompting guide.
const OFFICIAL_AUDIO_TAGS = new Set([
  "laughs", "laughs harder", "starts laughing", "wheezing", "whispers",
  "sighs", "exhales", "sarcastic", "curious", "excited", "crying",
  "snorts", "mischievously", "excitedly", "curiously", "impressed",
  "dramatically", "giggling", "with genuine belly laugh", "delighted",
  "amazed", "warmly"
]);

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--dry-run") {
      args.dryRun = true;
      continue;
    }
    if (!token.startsWith("--")) throw new Error(`Unexpected argument: ${token}`);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for ${token}`);
    args[token.slice(2)] = value;
    index += 1;
  }
  return args;
}

function assertPlainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
}

function extractAudioTags(text) {
  return [...text.matchAll(/\[([^\]]+)\]/gu)].map((match) => match[1]);
}

export function validateConfig(config) {
  assertPlainObject(config, "Configuration");
  if (!/^[AB]$/u.test(config.variant ?? "")) throw new Error("variant must be A or B.");
  if (config.model !== REQUIRED_MODEL) throw new Error(`model must be ${REQUIRED_MODEL}.`);
  if ((config.outputFormat ?? DEFAULT_OUTPUT_FORMAT) !== DEFAULT_OUTPUT_FORMAT) {
    throw new Error(`outputFormat must be ${DEFAULT_OUTPUT_FORMAT}.`);
  }
  if (!Number.isInteger(config.seed) || config.seed < 0 || config.seed > 4_294_967_295) {
    throw new Error("seed must be an integer from 0 through 4294967295.");
  }
  if (!Array.isArray(config.roles) || config.roles.length < 2) {
    throw new Error("roles must contain at least two dialogue turns.");
  }

  const orders = new Set();
  const voices = new Set();
  const speakers = new Set();
  const normalizedRoles = config.roles.map((role, index) => {
    assertPlainObject(role, `roles[${index}]`);
    if (!Number.isInteger(role.order) || role.order < 1) {
      throw new Error(`roles[${index}].order must be a positive integer.`);
    }
    if (orders.has(role.order)) throw new Error(`Duplicate role order: ${role.order}.`);
    orders.add(role.order);
    for (const field of ["speaker", "voiceId", "text"]) {
      if (typeof role[field] !== "string" || role[field].trim() === "") {
        throw new Error(`roles[${index}].${field} must be a non-empty string.`);
      }
    }
    if (!/^[A-Za-z0-9_-]{10,64}$/u.test(role.voiceId)) {
      throw new Error(`roles[${index}].voiceId has an invalid format.`);
    }
    const unknownTags = extractAudioTags(role.text).filter((tag) => !OFFICIAL_AUDIO_TAGS.has(tag));
    if (unknownTags.length > 0) throw new Error(`Unsupported audio tag(s): ${unknownTags.join(", ")}.`);
    voices.add(role.voiceId);
    speakers.add(role.speaker);
    return {
      order: role.order,
      speaker: role.speaker.trim(),
      voiceId: role.voiceId.trim(),
      text: role.text.trim()
    };
  });

  normalizedRoles.sort((left, right) => left.order - right.order);
  normalizedRoles.forEach((role, index) => {
    if (role.order !== index + 1) throw new Error("Role order must be consecutive and start at 1.");
  });
  if (voices.size !== 2 || speakers.size !== 2) {
    throw new Error("This experiment requires exactly two distinct speakers and voice IDs.");
  }
  const characterCount = normalizedRoles.reduce((sum, role) => sum + role.text.length, 0);
  if (characterCount > SAFE_REQUEST_CHARACTER_LIMIT) {
    throw new Error(`Dialogue has ${characterCount} characters; limit is ${SAFE_REQUEST_CHARACTER_LIMIT}.`);
  }
  return {
    variant: config.variant,
    title: String(config.title ?? "").trim(),
    model: config.model,
    outputFormat: config.outputFormat ?? DEFAULT_OUTPUT_FORMAT,
    seed: config.seed,
    roles: normalizedRoles,
    characterCount,
    voices: [...new Map(normalizedRoles.map((role) => [role.speaker, {
      speaker: role.speaker,
      voiceId: role.voiceId
    }])).values()]
  };
}

function skipId3v2(buffer) {
  if (buffer.length < 10 || buffer.toString("ascii", 0, 3) !== "ID3") return 0;
  const size = ((buffer[6] & 0x7f) << 21)
    | ((buffer[7] & 0x7f) << 14)
    | ((buffer[8] & 0x7f) << 7)
    | (buffer[9] & 0x7f);
  return 10 + size + ((buffer[5] & 0x10) !== 0 ? 10 : 0);
}

export function inspectMp3(buffer) {
  const mpeg1Bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const mpeg2Bitrates = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const baseSampleRates = [44_100, 48_000, 32_000];
  let position = skipId3v2(buffer);
  let frameCount = 0;
  let totalSamples = 0;
  let firstSampleRate = null;
  let bitrateTotal = 0;
  let lastFrameEnd = position;

  while (position + 4 <= buffer.length) {
    const header = buffer.readUInt32BE(position);
    const versionBits = (header >>> 19) & 0x3;
    const layerBits = (header >>> 17) & 0x3;
    const bitrateIndex = (header >>> 12) & 0xf;
    const sampleRateIndex = (header >>> 10) & 0x3;
    const padding = (header >>> 9) & 0x1;
    const valid = (header & 0xffe00000) === 0xffe00000
      && versionBits !== 1 && layerBits === 1
      && bitrateIndex > 0 && bitrateIndex < 15 && sampleRateIndex < 3;
    if (!valid) {
      if (frameCount > 0) break;
      position += 1;
      continue;
    }

    const isMpeg1 = versionBits === 3;
    const divisor = versionBits === 3 ? 1 : versionBits === 2 ? 2 : 4;
    const sampleRate = baseSampleRates[sampleRateIndex] / divisor;
    const bitrateKbps = (isMpeg1 ? mpeg1Bitrates : mpeg2Bitrates)[bitrateIndex];
    const frameLength = Math.floor((isMpeg1 ? 144_000 : 72_000) * bitrateKbps / sampleRate) + padding;
    if (position + frameLength > buffer.length) break;
    frameCount += 1;
    totalSamples += isMpeg1 ? 1_152 : 576;
    bitrateTotal += bitrateKbps;
    firstSampleRate ??= sampleRate;
    position += frameLength;
    lastFrameEnd = position;
  }

  if (frameCount === 0 || firstSampleRate === null) {
    throw new Error("Response is not a readable MP3 stream.");
  }
  const trailingBytes = buffer.length - lastFrameEnd;
  return {
    durationSeconds: totalSamples / firstSampleRate,
    frameCount,
    sampleRateHz: firstSampleRate,
    averageBitrateKbps: bitrateTotal / frameCount,
    trailingBytes,
    completeFrameStream: trailingBytes <= 1_024
  };
}

async function writeJsonAtomic(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const temporaryPath = `${path}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporaryPath, path);
}

async function readLedger(path) {
  if (!existsSync(path)) {
    return {
      schemaVersion: 1,
      maxPaidGenerations: MAX_PAID_GENERATIONS,
      maxTotalAttempts: MAX_TOTAL_ATTEMPTS,
      attempts: [],
      successfulGenerations: []
    };
  }
  const ledger = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(ledger.attempts) || !Array.isArray(ledger.successfulGenerations)) {
    throw new Error("Generation ledger is invalid.");
  }
  delete ledger.maxGenerationAttempts;
  ledger.maxPaidGenerations = MAX_PAID_GENERATIONS;
  ledger.maxTotalAttempts = MAX_TOTAL_ATTEMPTS;
  return ledger;
}

function loadApiKey(envFile) {
  if (!process.env.ELEVENLABS_API_KEY && existsSync(envFile)) process.loadEnvFile(envFile);
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is missing.");
  return apiKey;
}

function safeHeader(response, name) {
  const value = response.headers.get(name);
  return value && value.length <= 128 ? value : null;
}

export async function generateDialogue({ config, outputDirectory, envFile }) {
  const validated = validateConfig(config);
  const ledgerPath = resolve(outputDirectory, "generation-ledger.json");
  const ledger = await readLedger(ledgerPath);
  const potentiallyPaidAttempts = ledger.attempts.filter(
    (entry) => !(entry.status === "http-error" && entry.httpStatus === 401)
  );
  if (ledger.attempts.length >= MAX_TOTAL_ATTEMPTS) {
    throw new Error(`Generation guard: ${MAX_TOTAL_ATTEMPTS} total attempts already exist.`);
  }
  if (potentiallyPaidAttempts.length >= MAX_PAID_GENERATIONS) {
    throw new Error(`Paid generation guard: ${MAX_PAID_GENERATIONS} potentially paid attempts already exist.`);
  }
  if (potentiallyPaidAttempts.some((entry) => entry.variant === validated.variant)) {
    throw new Error(`Paid generation guard: variant ${validated.variant} was already potentially billed.`);
  }

  const attempt = {
    variant: validated.variant,
    startedAt: new Date().toISOString(),
    status: "started",
    inputCharacters: validated.characterCount
  };
  ledger.attempts.push(attempt);
  await writeJsonAtomic(ledgerPath, ledger);

  const apiKey = loadApiKey(envFile);
  const requestBody = {
    inputs: validated.roles.map((role) => ({ text: role.text, voice_id: role.voiceId })),
    model_id: validated.model,
    seed: validated.seed,
    apply_text_normalization: "auto"
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  const startedAt = performance.now();
  let response;
  try {
    // Intentionally one fetch call: EXP-02 forbids automatic retries/regenerations.
    response = await fetch(`${ENDPOINT}?output_format=${encodeURIComponent(validated.outputFormat)}`, {
      method: "POST",
      headers: { "content-type": "application/json", "xi-api-key": apiKey },
      body: JSON.stringify(requestBody),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
  const generationMs = Math.round(performance.now() - startedAt);
  if (!response.ok) {
    attempt.status = "http-error";
    attempt.httpStatus = response.status;
    attempt.elapsedMs = generationMs;
    await writeJsonAtomic(ledgerPath, ledger);
    throw new Error(`ElevenLabs request failed with HTTP ${response.status}; no retry was attempted.`);
  }

  const audio = Buffer.from(await response.arrayBuffer());
  const sha256 = createHash("sha256").update(audio).digest("hex");
  const generatedAt = new Date().toISOString();
  const audioFile = `EXP-02-${validated.variant}.mp3`;
  const metadataFile = `EXP-02-${validated.variant}.json`;
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(resolve(outputDirectory, audioFile), audio);
  let mp3;
  try {
    mp3 = inspectMp3(audio);
  } catch (error) {
    attempt.status = "audio-validation-failed";
    attempt.httpStatus = response.status;
    attempt.elapsedMs = generationMs;
    attempt.audioFile = audioFile;
    attempt.bytes = audio.length;
    attempt.sha256 = sha256;
    await writeJsonAtomic(ledgerPath, ledger);
    throw error;
  }
  const characterCostHeader = safeHeader(response, "character-cost");
  const billedCharacters = characterCostHeader && /^\d+$/u.test(characterCostHeader)
    ? Number(characterCostHeader) : null;
  const estimatedCharacters = billedCharacters ?? validated.characterCount;
  const metadata = {
    schemaVersion: 1,
    experiment: "EXP-02",
    variant: validated.variant,
    title: validated.title,
    generatedAt,
    endpoint: ENDPOINT,
    model: validated.model,
    outputFormat: validated.outputFormat,
    seed: validated.seed,
    roles: validated.roles,
    voices: validated.voices,
    usage: {
      inputCharacters: validated.characterCount,
      documentedSafeRequestLimit: SAFE_REQUEST_CHARACTER_LIMIT,
      billedCharacters,
      estimatedUsd: Number((estimatedCharacters / 1_000 * ESTIMATED_USD_PER_1K_CHARACTERS).toFixed(6)),
      estimateBasis: billedCharacters === null
        ? "inputCharacters × USD 0.10 / 1,000 characters"
        : "character-cost response header × USD 0.10 / 1,000 characters"
    },
    generation: {
      elapsedMs: generationMs,
      httpStatus: response.status,
      requestId: safeHeader(response, "request-id")
    },
    audio: {
      file: audioFile,
      mimeType: response.headers.get("content-type")?.split(";", 1)[0] ?? "audio/mpeg",
      bytes: audio.length,
      sha256,
      durationSeconds: Number(mp3.durationSeconds.toFixed(3)),
      mp3: {
        frameCount: mp3.frameCount,
        sampleRateHz: mp3.sampleRateHz,
        averageBitrateKbps: Number(mp3.averageBitrateKbps.toFixed(3)),
        trailingBytes: mp3.trailingBytes,
        completeFrameStream: mp3.completeFrameStream
      }
    },
    safety: {
      apiKeyStored: false,
      responseHeadersAllowlisted: ["character-cost", "request-id"],
      automaticRetries: 0
    }
  };

  await writeJsonAtomic(resolve(outputDirectory, metadataFile), metadata);
  attempt.status = "succeeded";
  attempt.httpStatus = response.status;
  attempt.elapsedMs = generationMs;
  attempt.audioFile = audioFile;
  attempt.metadataFile = metadataFile;
  attempt.bytes = audio.length;
  attempt.sha256 = sha256;
  ledger.successfulGenerations.push({
    variant: validated.variant,
    generatedAt,
    metadataFile,
    audioFile,
    inputCharacters: validated.characterCount,
    billedCharacters,
    sha256
  });
  await writeJsonAtomic(ledgerPath, ledger);
  return metadata;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.input) {
    throw new Error("Usage: node generate-dialogue.mjs --input <scenario.json> [--output-dir <dir>] [--env-file <file>] [--dry-run]");
  }
  const inputPath = resolve(args.input);
  const config = JSON.parse(readFileSync(inputPath, "utf8"));
  const validated = validateConfig(config);
  if (args.dryRun) {
    console.log(JSON.stringify({
      valid: true,
      variant: validated.variant,
      model: validated.model,
      roles: validated.roles.length,
      voices: validated.voices,
      characterCount: validated.characterCount,
      safeRequestCharacterLimit: SAFE_REQUEST_CHARACTER_LIMIT,
      input: basename(inputPath)
    }, null, 2));
    return;
  }
  if (!args["output-dir"]) throw new Error("--output-dir is required unless --dry-run is used.");
  const metadata = await generateDialogue({
    config,
    outputDirectory: resolve(args["output-dir"]),
    envFile: resolve(args["env-file"] ?? "../../.env.local")
  });
  console.log(JSON.stringify({
    variant: metadata.variant,
    audio: metadata.audio.file,
    metadata: `EXP-02-${metadata.variant}.json`,
    generationMs: metadata.generation.elapsedMs,
    durationSeconds: metadata.audio.durationSeconds,
    bytes: metadata.audio.bytes,
    sha256: metadata.audio.sha256,
    billedCharacters: metadata.usage.billedCharacters,
    estimatedUsd: metadata.usage.estimatedUsd
  }, null, 2));
}

const isEntryPoint = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntryPoint) {
  main().catch((error) => {
    console.error(`EXP-02: ${error.message}`);
    process.exitCode = 1;
  });
}
