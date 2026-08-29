import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { promisify } from "node:util";

import { createTtsPostHandler } from "../app/api/tts/route.ts";
import { getKnowledgeRuntimeSummary, isLiveTutorEligible } from "../lib/knowledge/runtime.ts";
import { parseGroundedSessionAction } from "../lib/session/grounded-contracts.ts";
import { executeGroundedSessionAction } from "../lib/session/grounded-runtime.ts";

const run = promisify(execFile);
const repoRoot = new URL("../", import.meta.url);

/** The commit INT-P03 started from. */
const BASE_SHA = "64454745774f3f8448c7b25659231cb35aaa6e6a";
/**
 * The commit INT-P03 ended at. EXP-09 pins the isolation check to the closed `BASE..HEAD` range of
 * the stage it describes. Diffing the working tree instead made the assertion drift onto every
 * later branch, so a stage that is *allowed* to touch `lib/coach/` would have been reported as an
 * INT-P03 violation. Pinning both ends keeps the INT-P03 guarantee permanently true and checkable.
 */
const P03_HEAD_SHA = "9325f1ff4a80bc3b134005967ee055c7db6b00ee";

const ELEVEN = {
  ELEVENLABS_API_KEY: "eleven-key",
  ELEVENLABS_VOICE_ID: "t9akNmCDhz230CEXOYmn",
  ELEVENLABS_MODEL_ID: "eleven_flash_v2_5",
};

function start(module_id = "M01", cefr_level = "A1", session_seed = "tts-grounded-bridge") {
  return executeGroundedSessionAction(parseGroundedSessionAction({
    action: "start", module_id, cefr_level, session_seed,
  }));
}

function submit(session, learner_transcript) {
  return executeGroundedSessionAction(parseGroundedSessionAction({
    action: "submit_turn",
    session,
    learner_transcript,
    expected_turn_number: session.turn_number + 1,
  }));
}

function groundedBody(session, turn_number) {
  return { mode: "grounded-session-turn", session, turn_number };
}

function post(handler, body) {
  return handler(
    new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

function harness(environment, extra = {}) {
  const calls = [];
  const handler = createTtsPostHandler({
    cache: new Map(),
    environment: async () => environment,
    fetcher: async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(new Uint8Array([73, 68, 51]), {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    },
    ...extra,
  });
  return { calls, handler };
}

async function source(path) {
  return readFile(new URL(path, repoRoot), "utf8");
}

async function collectSources(directory) {
  const files = [];
  let entries;
  try {
    entries = await readdir(new URL(directory, repoRoot), { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    const path = `${directory}${entry.name}`;
    if (entry.isDirectory()) files.push(...(await collectSources(`${path}/`)));
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(path);
  }
  return files;
}

// ---------------------------------------------------------------------------
// Legacy compatibility (belt-and-suspenders: the shared `synthesize` path is
// now used by both contracts, so a quick regression check lives here too).
// ---------------------------------------------------------------------------

test("the legacy scriptId contract still works after the grounded bridge is added", async () => {
  const { calls, handler } = harness(ELEVEN);

  const ok = await post(handler, { scriptId: "coffee-v1" });
  assert.equal(ok.status, 200);
  assert.equal(calls.length, 1);

  const unknown = await post(handler, { scriptId: "does-not-exist" });
  assert.equal(unknown.status, 400);

  const extraKey = await post(handler, { scriptId: "coffee-v1", voice: "x" });
  assert.equal(extraKey.status, 400);

  const { calls: invalidCalls, handler: invalidHandler } = harness({ TTS_PROVIDER: "bogus" });
  const invalidProvider = await post(invalidHandler, { scriptId: "coffee-v1" });
  assert.equal(invalidProvider.status, 503);
  assert.equal(invalidCalls.length, 0);
});

// ---------------------------------------------------------------------------
// Shape rejection
// ---------------------------------------------------------------------------

test("client-supplied text of any kind is rejected on the grounded contract", async () => {
  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  const { calls, handler } = harness(ELEVEN, { itemEligibility: () => true });

  for (const extra of [
    { text: "attacker text" },
    { tts_text: "attacker text" },
    { coach_text: "attacker text" },
  ]) {
    const response = await post(handler, { ...groundedBody(active, 1), ...extra });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Invalid voice request." });
  }
  assert.equal(calls.length, 0);
});

test("client-supplied provider/model/voice identity is rejected on the grounded contract", async () => {
  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  const { calls, handler } = harness(ELEVEN, { itemEligibility: () => true });

  for (const extra of [
    { provider: "fish" },
    { model: "s2.1-pro" },
    { voice: "voice-e" },
    { voice_id: "attacker-voice" },
    { reference_id: "attacker-voice" },
    { fish_reference_id: "attacker-voice" },
    { api_key: "leak-me" },
  ]) {
    const response = await post(handler, { ...groundedBody(active, 1), ...extra });
    assert.equal(response.status, 400);
  }
  assert.equal(calls.length, 0);
});

test("scriptId alongside the grounded mode is rejected, not merged", async () => {
  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  const { calls, handler } = harness(ELEVEN, { itemEligibility: () => true });

  const response = await post(handler, { ...groundedBody(active, 1), scriptId: "coffee-v1" });
  assert.equal(response.status, 400);
  assert.equal(calls.length, 0);
});

test("a malformed session snapshot is rejected", async () => {
  const { calls, handler } = harness(ELEVEN, { itemEligibility: () => true });

  for (const session of [null, {}, "not-an-object", [], { module_id: "M01" }]) {
    const response = await post(handler, groundedBody(session, 1));
    assert.equal(response.status, 400);
  }
  assert.equal(calls.length, 0);
});

test("an oversized body is rejected with 413 before JSON parsing or provider work", async () => {
  const { calls, handler } = harness(ELEVEN, { itemEligibility: () => true });
  const oversized = JSON.stringify({
    mode: "grounded-session-turn",
    session: "x".repeat(70_000),
    turn_number: 1,
  });

  const response = await post(handler, oversized);
  assert.equal(response.status, 413);
  assert.equal(calls.length, 0);
});

test("a turn_number that does not exist in the reconciled session is rejected", async () => {
  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  const { calls, handler } = harness(ELEVEN, { itemEligibility: () => true });

  const response = await post(handler, groundedBody(active, 2));
  assert.equal(response.status, 400);
  assert.equal(calls.length, 0);
});

// ---------------------------------------------------------------------------
// Tamper resistance
// ---------------------------------------------------------------------------

test("tampered tts_text, used ids, source ids, or plan/grounding identity are rejected before any provider work", async () => {
  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  const { calls, handler } = harness(ELEVEN, { itemEligibility: () => true });

  const tampered = [
    { ...active, plan_id: "fake-plan" },
    { ...active, grounding_id: "fake-grounding" },
    { ...active, used_target_item_ids: ["fake-item"] },
    { ...active, source_ids: ["fake-source"] },
    {
      ...active,
      turns: active.turns.map((turn) => ({
        ...turn,
        coach_response: { ...turn.coach_response, tts_text: "attacker controlled speech" },
      })),
    },
    {
      ...active,
      turns: active.turns.map((turn) => ({
        ...turn,
        coach_response: { ...turn.coach_response, used_target_item_ids: ["fake-item"] },
      })),
    },
    {
      ...active,
      turns: active.turns.map((turn) => ({
        ...turn,
        coach_response: { ...turn.coach_response, used_supporting_review_item_ids: ["fake-item"] },
      })),
    },
  ];

  for (const snapshot of tampered) {
    const response = await post(handler, groundedBody(snapshot, 1));
    assert.equal(response.status, 400, `expected 400 for a tampered ${Object.keys(snapshot).join(",")} snapshot`);
  }
  assert.equal(calls.length, 0, "no tampered snapshot ever reaches the provider");
});

// ---------------------------------------------------------------------------
// Eligibility gate
// ---------------------------------------------------------------------------

test("a real M01/A1 turn reconciles cleanly but is 409 because nothing is signed off yet", async () => {
  assert.equal(getKnowledgeRuntimeSummary().live_tutor_gate.signed_off_count, 0);

  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  assert.ok(active.turns[0].coach_response.used_target_item_ids.length > 0, "the turn must actually use content");

  const { calls, handler } = harness(ELEVEN);
  const response = await post(handler, groundedBody(active, 1));

  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: "Voice content is not approved for live tutoring." });
  assert.equal(calls.length, 0);
});

test("isLiveTutorEligible rejects a blocked item exactly like a pending one", () => {
  assert.equal(isLiveTutorEligible({ runtime_status: "approved", live_tutor_review_status: "blocked" }), false);
  assert.equal(isLiveTutorEligible({ runtime_status: "approved", live_tutor_review_status: "pending_native_review" }), false);
  assert.equal(isLiveTutorEligible({ runtime_status: "review_required", live_tutor_review_status: "signed_off" }), false);
});

test("an ineligible id from the injected resolver (modelling a blocked item) is 409 before any provider work", async () => {
  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  const { calls, handler } = harness(ELEVEN, { itemEligibility: () => false });

  const response = await post(handler, groundedBody(active, 1));
  assert.equal(response.status, 409);
  assert.equal(calls.length, 0);
});

test("eligibility is rechecked before any cache read or provider fetch", async () => {
  const getCalls = [];
  const store = new Map();
  const fakeCache = {
    get(key) {
      getCalls.push(key);
      return store.get(key);
    },
    set(key, value) {
      store.set(key, value);
    },
  };
  let fetchCalls = 0;

  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  const handler = createTtsPostHandler({
    cache: fakeCache,
    environment: async () => ELEVEN,
    fetcher: async () => {
      fetchCalls += 1;
      return new Response(new Uint8Array([1]), { status: 200, headers: { "Content-Type": "audio/mpeg" } });
    },
    itemEligibility: () => false,
  });

  const response = await post(handler, groundedBody(active, 1));
  assert.equal(response.status, 409);
  assert.equal(getCalls.length, 0, "cache must not be consulted before eligibility passes");
  assert.equal(fetchCalls, 0, "the provider must not be called before eligibility passes");
});

test("the grounded bridge never reads the global live_tutor_enabled summary", async () => {
  for (const file of ["lib/voice/grounded.ts", "app/api/tts/route.ts"]) {
    const text = await source(file);
    assert.doesNotMatch(text, /live_tutor_enabled|getLiveTutorGateSummary/, `${file} must stay item-wise`);
  }
});

// ---------------------------------------------------------------------------
// Injected success path
// ---------------------------------------------------------------------------

test("an eligible grounded turn synthesizes audio from the exact server-derived tts_text, calling the provider once", async () => {
  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  const turn = active.turns[0];
  const { calls, handler } = harness(ELEVEN, { itemEligibility: () => true });

  const response = await post(handler, groundedBody(active, 1));

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^audio\/mpeg\b/i);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(calls.length, 1);

  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.text, turn.coach_response.tts_text);
  assert.ok(sent.text.length > 0 && sent.text.length <= 600);
});

test("a duplicate grounded request is served from cache without a second provider call", async () => {
  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  const { calls, handler } = harness(ELEVEN, { itemEligibility: () => true });

  const first = await post(handler, groundedBody(active, 1));
  const second = await post(handler, groundedBody(active, 1));

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(calls.length, 1, "the second identical request is a cache hit");
});

test("the grounded cache key varies with turn text and with provider", async () => {
  let session = start("M02", "A2", "tts-grounded-cache");
  session = submit(session, "Hello. I am ready to practice.");
  session = submit(session, "This is my second response.");
  assert.notEqual(session.turns[0].coach_response.tts_text, session.turns[1].coach_response.tts_text);

  const cache = new Map();
  const calls = [];
  let environment = ELEVEN;
  const handler = createTtsPostHandler({
    cache,
    environment: async () => environment,
    fetcher: async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(new Uint8Array([1]), { status: 200, headers: { "Content-Type": "audio/mpeg" } });
    },
    itemEligibility: () => true,
  });

  await post(handler, groundedBody(session, 1));
  await post(handler, groundedBody(session, 2));
  assert.equal(calls.length, 2, "different turns speak different text and both miss the cache");

  environment = { ...ELEVEN, FISH_API_KEY: "server-only-fish-key", TTS_PROVIDER: "fish" };
  await post(handler, groundedBody(session, 1));
  assert.equal(calls.length, 3, "switching provider is a cache miss even for the same turn");

  await post(handler, groundedBody(session, 1));
  assert.equal(calls.length, 3, "the Fish render of turn 1 is now cached");
});

test("cached grounded audio is not served once eligibility turns false for the same request", async () => {
  const ready = start();
  const active = submit(ready, "Hello. I am ready to practice.");
  const cache = new Map();
  let fetchCalls = 0;
  const fetcher = async () => {
    fetchCalls += 1;
    return new Response(new Uint8Array([1]), { status: 200, headers: { "Content-Type": "audio/mpeg" } });
  };

  const eligibleHandler = createTtsPostHandler({
    cache,
    environment: async () => ELEVEN,
    fetcher,
    itemEligibility: () => true,
  });
  const first = await post(eligibleHandler, groundedBody(active, 1));
  assert.equal(first.status, 200);
  assert.equal(fetchCalls, 1);

  const ineligibleHandler = createTtsPostHandler({
    cache,
    environment: async () => ELEVEN,
    fetcher,
    itemEligibility: () => false,
  });
  const second = await post(ineligibleHandler, groundedBody(active, 1));
  assert.equal(second.status, 409);
  assert.equal(fetchCalls, 1, "no new provider call happens either");
  assert.notEqual(second.headers.get("content-type"), "audio/mpeg");
});

// ---------------------------------------------------------------------------
// Import direction and branch isolation
// ---------------------------------------------------------------------------

test("no session, coach, or knowledge module imports the voice layer", async () => {
  for (const directory of ["lib/session/", "lib/coach/", "lib/knowledge/"]) {
    for (const file of await collectSources(directory)) {
      const text = await source(file);
      assert.doesNotMatch(text, /from\s+["'][^"']*\/voice\//, `${file} must not import the voice layer`);
    }
  }
});

test("INT-P03 touches no coach, knowledge, or session-runtime file besides the one permitted export", async () => {
  const { stdout } = await run("git", ["diff", "--name-only", BASE_SHA, P03_HEAD_SHA], { cwd: repoRoot });
  const changed = stdout.split("\n").map((line) => line.trim()).filter(Boolean);
  assert.ok(changed.length > 0, "the isolation check must actually see the INT-P03 changes");

  const forbiddenPrefixes = ["lib/coach/", "app/api/coach/", "app/api/session/", "lib/knowledge/", "knowledge/"];
  for (const file of changed) {
    assert.ok(!forbiddenPrefixes.some((prefix) => file.startsWith(prefix)), `INT-P03 must not modify ${file}`);
    if (file.startsWith("lib/session/")) {
      assert.equal(file, "lib/session/grounded-contracts.ts", `INT-P03 may only touch lib/session/grounded-contracts.ts, saw ${file}`);
    }
  }
});

test("the added session export only delegates to the existing internal parser", async () => {
  const text = await source("lib/session/grounded-contracts.ts");
  const match = text.match(/export function parseGroundedSessionSnapshot\([^)]*\)[^{]*\{([^}]*)\}/);
  assert.ok(match, "parseGroundedSessionSnapshot must exist");
  assert.match(match[1].trim(), /^return parseSessionSnapshot\(value\);$/, "it must not duplicate validation");
});
