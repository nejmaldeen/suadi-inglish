import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const READINESS_MESSAGE = "Fish TTS connector: Ready locally — Live call not executed";
const FISH_KEY = "server-only-fish-key";

async function loadWorker() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker;
}

async function renderExp07A(worker) {
  const response = await worker.fetch(
    new Request("http://localhost/exp-07a", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
  return { response, html: await response.text() };
}

test("/exp-07a reports the connector without exposing the key", async (t) => {
  const previous = {
    TTS_PROVIDER: process.env.TTS_PROVIDER,
    FISH_API_KEY: process.env.FISH_API_KEY,
  };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const worker = await loadWorker();

  await t.test("renders the connector facts when Fish is configured", async () => {
    process.env.TTS_PROVIDER = "fish";
    process.env.FISH_API_KEY = FISH_KEY;

    const { response, html } = await renderExp07A(worker);

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
    assert.match(html, /Fish configured/);
    assert.doesNotMatch(html, /Fish not configured/);
    assert.match(html, /voice-e/);
    assert.match(html, /s2\.1-pro-free/);
    assert.match(html, />mp3</);
    assert.match(html, /balanced/);
    assert.match(html, /150/);
    assert.ok(html.includes(READINESS_MESSAGE), "the readiness line is rendered verbatim");
  });

  await t.test("never renders the key or a live-call control", async () => {
    process.env.TTS_PROVIDER = "fish";
    process.env.FISH_API_KEY = FISH_KEY;

    const { html } = await renderExp07A(worker);

    assert.doesNotMatch(html, new RegExp(FISH_KEY));
    assert.doesNotMatch(html, /FISH_API_KEY\s*[:=]/);
    assert.doesNotMatch(html, /Bearer\s+(?!\[redacted\])\S/);
    assert.doesNotMatch(html, /<button/i, "the diagnostics page offers no live-call control");
    assert.doesNotMatch(html, /<form/i);
  });

  await t.test("reports the unconfigured state without failing", async () => {
    process.env.TTS_PROVIDER = "fish";
    delete process.env.FISH_API_KEY;

    const { response, html } = await renderExp07A(worker);

    assert.equal(response.status, 200);
    assert.match(html, /Fish not configured/);
    assert.match(html, /voice-e/);
    assert.ok(html.includes(READINESS_MESSAGE), "the readiness line survives the unconfigured state");
  });

  await t.test("shows the selected provider when Fish is not selected", async () => {
    process.env.TTS_PROVIDER = "elevenlabs";
    process.env.FISH_API_KEY = FISH_KEY;

    const { html } = await renderExp07A(worker);
    assert.match(html, /elevenlabs/);
    assert.doesNotMatch(html, new RegExp(FISH_KEY));
  });
});

test("the diagnostics page source holds no client-side Fish call", async () => {
  const source = await readFile(new URL("../app/exp-07a/page.tsx", import.meta.url), "utf8");

  assert.doesNotMatch(source, /"use client"/);
  assert.doesNotMatch(source, /\bfetch\s*\(/);
  assert.doesNotMatch(source, /onClick/);
  assert.doesNotMatch(source, /generateFishSpeech|buildFishTtsRequest/);
  // The page may name the variable as an operator label, but must never read it.
  assert.doesNotMatch(source, /\.FISH_API_KEY\b/, "the page never dereferences the key");
  assert.doesNotMatch(source, /FISH_API_KEY\s*[:=,}\]]/, "the page never destructures or indexes the key");
  assert.match(source, /describeFishTtsConfiguration/);
});
