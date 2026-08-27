import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { promisify } from "node:util";

const run = promisify(execFile);
const repoRoot = new URL("../", import.meta.url);

/**
 * The commit this branch's voice track is measured against. On INT-P02A the voice
 * work sits on top of the EXP-08A.2 content gate, so EXP-08A.2 is the base that
 * isolates the INT-P01 contribution; diffing against an older content base would
 * also sweep in the EXP-08A.1/08A.2 knowledge files and report them as
 * voice-track changes.
 */
const BASE_SHA = "dd97dc2dad206e80426cf4d9abcebf1d18c5d4de";

/** The one module allowed to perform an HTTP request against Fish TTS. */
const CANONICAL_TRANSPORT = "lib/voice/fish.ts";

/** Every module that exposes a Fish TTS generate-* entry point. */
const FISH_TTS_CONNECTORS = ["lib/voice/fish.ts", "lib/fish/tts.ts", "lib/fish/audition.ts"];

async function source(path) {
  return readFile(new URL(path, repoRoot), "utf8");
}

async function collectSources(directory) {
  const files = [];
  for (const entry of await readdir(new URL(directory, repoRoot), { withFileTypes: true })) {
    const path = `${directory}${entry.name}`;
    if (entry.isDirectory()) files.push(...(await collectSources(`${path}/`)));
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(path);
  }
  return files;
}

test("only the canonical transport performs a Fish TTS HTTP request", async () => {
  const paths = [...(await collectSources("lib/")), ...(await collectSources("app/"))];

  for (const path of paths) {
    const text = await source(path);
    if (!/api\.fish\.audio\/v1\/tts/.test(text)) continue;
    assert.equal(
      path,
      CANONICAL_TRANSPORT,
      `${path} hardcodes the Fish TTS endpoint; it must import it from ${CANONICAL_TRANSPORT}`,
    );
  }
});

test("the legacy Fish TTS connectors delegate instead of re-implementing the transport", async () => {
  for (const path of ["lib/fish/tts.ts", "lib/fish/audition.ts"]) {
    const text = await source(path);

    assert.match(text, /postFishTtsAudio/, `${path} must route through the canonical transport`);
    assert.match(text, /from "\.\.\/voice\/fish\.ts"/, `${path} must import the canonical transport`);

    // No private HTTP call, no private timeout wiring, no private validation.
    assert.doesNotMatch(text, /\bfetcher\(/, `${path} still calls a fetcher directly`);
    assert.doesNotMatch(text, /new AbortController\(/, `${path} still owns an abort controller`);
    assert.doesNotMatch(text, /response\.(ok|arrayBuffer|headers)/, `${path} still inspects a raw response`);
    assert.doesNotMatch(text, /startsWith\("audio/, `${path} keeps a private content-type check`);
  }
});

/**
 * Walk the value-level import graph from an entry module, following relative
 * specifiers only. Type-only imports are stripped first, because sharing a
 * `type` alias between modules does not put a transport on a request path.
 */
async function reachableModules(entry) {
  const seen = new Set();
  const queue = [entry];

  while (queue.length) {
    const current = queue.shift();
    if (seen.has(current)) continue;
    seen.add(current);

    let text;
    try {
      text = await source(current);
    } catch {
      continue;
    }

    const values = text.replace(/^\s*import\s+type\s[^;]*;/gm, "").replace(/\btype\s+\{[^}]*\}/g, "");
    const directory = new URL(current, repoRoot);

    for (const match of values.matchAll(/from\s+"(\.[^"]+)"/g)) {
      const resolved = new URL(match[1], directory).href.slice(repoRoot.href.length);
      queue.push(resolved);
    }
  }

  return seen;
}

test("no request path can reach two Fish TTS transports", async () => {
  // Each Fish-backed route, and the one transport it is allowed to reach.
  const routes = {
    "app/api/tts/route.ts": "lib/voice/fish.ts",
    "app/api/fish/tts/route.ts": "lib/fish/tts.ts",
    "app/api/fish/tts/audition/route.ts": "lib/fish/audition.ts",
  };

  for (const [route, allowed] of Object.entries(routes)) {
    const reachable = await reachableModules(route);
    const reached = FISH_TTS_CONNECTORS.filter((connector) => reachable.has(connector));

    // The canonical transport is reachable from every path by design; what
    // must never happen is a path reaching two *connectors*.
    const connectors = reached.filter((connector) => connector !== CANONICAL_TRANSPORT);
    assert.ok(connectors.length <= 1, `${route} reaches two Fish connectors: ${connectors.join(", ")}`);

    const entry = allowed === CANONICAL_TRANSPORT ? CANONICAL_TRANSPORT : allowed;
    assert.ok(reachable.has(entry), `${route} must reach ${entry}`);
    assert.ok(reachable.has(CANONICAL_TRANSPORT), `${route} must funnel into ${CANONICAL_TRANSPORT}`);

    for (const other of Object.keys(routes)) {
      if (routes[other] === allowed || routes[other] === CANONICAL_TRANSPORT) continue;
      assert.ok(!reachable.has(routes[other]), `${route} must not reach ${routes[other]}`);
    }
  }

  // /api/tts reaches Fish only through the provider layer, never directly.
  const ttsRoute = await source("app/api/tts/route.ts");
  assert.match(ttsRoute, /lib\/voice\/provider\.ts/);
  assert.doesNotMatch(ttsRoute, /lib\/fish\//, "/api/tts must not touch a legacy Fish connector");
});

test("every Fish TTS connector funnels into the single canonical transport", async () => {
  const canonical = await source(CANONICAL_TRANSPORT);

  // Exactly one place issues the request and validates the response.
  assert.equal(canonical.split("await fetcher(").length - 1, 1, "one fetch call site only");
  assert.equal(canonical.split("isAudioContentType(header)").length - 1, 1, "one validation site only");
  assert.equal(canonical.split("FISH_TTS_URL = ").length - 1, 1, "the endpoint is declared once");

  for (const connector of FISH_TTS_CONNECTORS) {
    const text = await source(connector);
    assert.equal(
      text.split("api.fish.audio").length - 1,
      connector === CANONICAL_TRANSPORT ? 1 : 0,
      `${connector} must not restate the endpoint`,
    );
  }
});

test("an unrecognised TTS_PROVIDER fails closed for every spelling in the brief", async () => {
  const { resolveTtsProvider } = await import("../lib/voice/provider.ts");
  const { createTtsPostHandler } = await import("../app/api/tts/route.ts");

  const environment = {
    ELEVENLABS_API_KEY: "eleven-key",
    ELEVENLABS_VOICE_ID: "voice",
    ELEVENLABS_MODEL_ID: "model",
    FISH_API_KEY: "server-only-fish-key",
  };

  for (const value of ["fihs", "openai", "azure", "eleven labs", "Fishh"]) {
    assert.equal(resolveTtsProvider({ TTS_PROVIDER: value }), "invalid", `${value} must not resolve`);

    let calls = 0;
    const handler = createTtsPostHandler({
      cache: new Map(),
      environment: async () => ({ ...environment, TTS_PROVIDER: value }),
      fetcher: async () => {
        calls += 1;
        return new Response(new Uint8Array([1]), { status: 200 });
      },
    });

    const response = await handler(
      new Request("http://localhost/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scriptId: "coffee-v1" }),
      }),
    );

    assert.equal(response.status, 503, `${value} must fail closed`);
    const payload = JSON.stringify(await response.json());
    assert.doesNotMatch(payload, new RegExp(value.replace(/ /g, "\\s")), "the bad value is never echoed");
    assert.doesNotMatch(payload, /eleven-key|server-only-fish-key/, "no secret is echoed");
    assert.equal(calls, 0, `${value} must make zero outbound calls`);
  }
});

test("no Fish or ElevenLabs call escapes to the real network", async () => {
  const { generateSpeech } = await import("../lib/voice/provider.ts");
  const { generateFishExpressiveSpeech } = await import("../lib/fish/tts.ts");
  const { generateFishAuditionClip } = await import("../lib/fish/audition.ts");
  const { FISH_AUDITION_SCRIPTS } = await import("../lib/fish/audition-contracts.ts");

  const realFetch = globalThis.fetch;
  let escaped = 0;
  globalThis.fetch = async (...args) => {
    escaped += 1;
    throw new Error(`live network call attempted: ${String(args[0])}`);
  };

  const injected = [];
  const fetcher = async (url) => {
    injected.push(String(url));
    return new Response(new Uint8Array([73, 68, 51]), {
      status: 200,
      headers: { "Content-Type": "audio/mpeg" },
    });
  };

  try {
    const env = { FISH_API_KEY: "server-only-fish-key" };
    const scriptId = Object.keys(FISH_AUDITION_SCRIPTS)[0];
    await generateSpeech("hello", { ...env, TTS_PROVIDER: "fish" }, fetcher);
    await generateFishExpressiveSpeech("hello", env, fetcher);
    await generateFishAuditionClip("reference-id-value", scriptId, env, fetcher);
  } finally {
    globalThis.fetch = realFetch;
  }

  assert.equal(escaped, 0, "every connector used the injected fetcher");
  assert.equal(injected.length, 3, "each connector issued exactly one request");
  assert.deepEqual([...new Set(injected)], ["https://api.fish.audio/v1/tts"]);
});

test("the TTS suites open no raw network client", async () => {
  const suites = [
    "fish-tts-provider.test.mjs",
    "tts-provider-selection.test.mjs",
    "tts-route-fish.test.mjs",
    "tts-route.test.mjs",
    "tts-transport-isolation.test.mjs",
  ];

  // Every token is assembled at runtime so this scanner, which is itself one
  // of the scanned suites, does not match on its own source text.
  const node = "node:";
  const rawClient = new RegExp(
    ["un" + "dici", `${node}https`, `${node}http\\b`, `${node}net\\b`].join("|"),
  );

  for (const name of suites) {
    const text = await source(`tests/${name}`);
    assert.doesNotMatch(text, rawClient, `${name} opens a raw client`);
    assert.doesNotMatch(text, /^\s*(?:const|let)\s+\w+\s*=\s*await\s+fetch\(/m, `${name} calls fetch directly`);
  }
});

test("INT-P01 changes no content, knowledge or session file", async () => {
  const { stdout } = await run("git", ["diff", "--name-only", BASE_SHA], { cwd: repoRoot });
  const changed = stdout.split("\n").map((line) => line.trim()).filter(Boolean);

  assert.ok(changed.length > 0, "the isolation check must actually see the INT-P01 changes");

  const forbidden = [
    "knowledge/",
    "lib/knowledge/",
    "app/api/knowledge/",
    "app/api/session/",
    "app/api/coach/",
    "app/page.tsx",
    "package.json",
    "package-lock.json",
  ];

  for (const file of changed) {
    assert.ok(
      !forbidden.some((prefix) => file === prefix || file.startsWith(prefix)),
      `INT-P01 must not modify ${file}`,
    );
    assert.doesNotMatch(file, /english-foundations/, `INT-P01 must not touch ${file}`);
  }
});
