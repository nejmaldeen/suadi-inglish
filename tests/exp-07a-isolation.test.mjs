import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import test from "node:test";
import { promisify } from "node:util";

const run = promisify(execFile);
const repoRoot = new URL("../", import.meta.url);

/** Paths owned by the parallel EXP-06D / knowledge / coach tracks. */
const FOREIGN_PREFIXES = [
  "lib/knowledge/",
  "lib/coach/",
  "app/api/coach/",
  "app/api/knowledge/",
  "app/exp-06c/",
  "app/exp-06d/",
  "app/page.tsx",
  "package.json",
  "package-lock.json",
];

const OWNED_PREFIXES = ["lib/voice/", "app/api/tts/", "app/exp-07a/", "tests/", "docs/"];

const BASE = "exp/06b-knowledge-runtime-integration";

function lines(stdout) {
  return stdout.split("\n").map((line) => line.trim()).filter(Boolean);
}

/**
 * Everything EXP-07A adds on top of the 06B base: committed changes, tracked
 * edits still in the working tree, and files not yet added to the index.
 */
async function changedFiles() {
  const tracked = await run("git", ["diff", "--name-only", BASE], { cwd: repoRoot });
  const untracked = await run("git", ["ls-files", "--others", "--exclude-standard"], { cwd: repoRoot });
  return [...new Set([...lines(tracked.stdout), ...lines(untracked.stdout)])];
}

test("EXP-07A touches only its own files", async () => {
  const files = await changedFiles();
  assert.ok(files.length > 0, "the isolation check must actually see the EXP-07A changes");

  for (const file of files) {
    assert.ok(
      !FOREIGN_PREFIXES.some((prefix) => file === prefix || file.startsWith(prefix)),
      `EXP-07A must not modify ${file}`,
    );
    assert.ok(
      OWNED_PREFIXES.some((prefix) => file.startsWith(prefix)),
      `${file} is outside the EXP-07A ownership list`,
    );
  }
});

async function collectSources(directory) {
  const files = [];
  for (const entry of await readdir(new URL(directory, repoRoot), { withFileTypes: true })) {
    const path = `${directory}${entry.name}`;
    if (entry.isDirectory()) files.push(...(await collectSources(`${path}/`)));
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(path);
  }
  return files;
}

test("the EXP-07A voice path never starts a Fish Agent or Knowledge Base", async () => {
  const paths = [
    ...(await collectSources("lib/voice/")),
    ...(await collectSources("app/api/tts/")),
    ...(await collectSources("app/exp-07a/")),
  ];

  for (const path of paths) {
    const source = await readFile(new URL(path, repoRoot), "utf8");
    assert.doesNotMatch(source, /@fishaudio\/agent-client/, `${path} imports the Fish Agent client`);
    assert.doesNotMatch(source, /AgentSession|SessionToken/, `${path} references a Fish Agent session`);
    assert.doesNotMatch(source, /knowledge_base|kb_id|\/knowledge\//i, `${path} references a Knowledge Base`);
    assert.doesNotMatch(source, /lib\/knowledge|lib\/coach/, `${path} imports a Codex-owned module`);
  }
});

test("no EXP-07A source hardcodes a credential", async () => {
  const paths = [
    ...(await collectSources("lib/voice/")),
    ...(await collectSources("app/api/tts/")),
    ...(await collectSources("app/exp-07a/")),
  ];

  for (const path of paths) {
    const source = await readFile(new URL(path, repoRoot), "utf8");
    // A literal key would appear as a long opaque token or a provider prefix.
    assert.doesNotMatch(source, /\b(sk|xi|fk)-[A-Za-z0-9_-]{16,}/, `${path} contains a literal key`);
    assert.doesNotMatch(source, /Bearer\s+[A-Za-z0-9]{16,}/, `${path} contains a literal bearer token`);
  }
});

test("only Voice E's public reference id is pinned, and only in the alias table", async () => {
  const voiceE = "484c034fdef64ec38fe3f5b7ce5a5543";
  const fish = await readFile(new URL("lib/voice/fish.ts", repoRoot), "utf8");

  const occurrences = fish.split(voiceE).length - 1;
  assert.equal(occurrences, 1, "Voice E is declared exactly once");
  assert.match(fish, /FISH_VOICE_ALIASES\s*=\s*\{[^}]*"voice-e":\s*"484c034fdef64ec38fe3f5b7ce5a5543"/s);

  const provider = await readFile(new URL("lib/voice/provider.ts", repoRoot), "utf8");
  const route = await readFile(new URL("app/api/tts/route.ts", repoRoot), "utf8");
  assert.doesNotMatch(provider, new RegExp(voiceE));
  assert.doesNotMatch(route, new RegExp(voiceE));
});

test("the EXP-07A test suite performs no live network call", async () => {
  const names = (await readdir(new URL("tests/", repoRoot))).filter((name) =>
    ["fish-tts-provider.test.mjs", "tts-provider-selection.test.mjs", "tts-route-fish.test.mjs"].includes(name),
  );
  assert.equal(names.length, 3, "all three EXP-07A behaviour suites are present");

  for (const name of names) {
    const source = await readFile(new URL(`tests/${name}`, repoRoot), "utf8");
    // Every provider call in these suites is handed an explicit mock fetcher.
    assert.doesNotMatch(source, /(?<!async \()\bglobalThis\.fetch\b/, `${name} reaches for the real fetch`);
    assert.doesNotMatch(source, /^\s*(?:const|let)\s+\w+\s*=\s*await\s+fetch\(/m, `${name} calls fetch directly`);
    assert.doesNotMatch(source, /undici|node:https|node:http\b/, `${name} opens a raw client`);
  }
});
