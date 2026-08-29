/**
 * INTERNAL-TEST-GATE-01 — the narrow M01/A1 internal voice render gate.
 *
 * The gate is a server-side permission to render audio for one authorized
 * internal slice so the founder can run one monitored voice smoke test. It is
 * NOT eligibility: `isLiveTutorEligible()` remains the only production truth,
 * and every governance count is asserted here to be untouched.
 *
 * No test in this file performs a live provider or network call: every handler
 * is built with an injected fetcher.
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { promisify } from "node:util";

import { createTtsPostHandler } from "../app/api/tts/route.ts";
import {
  createLessonContext,
  getItemById,
  getKnowledgeRuntimeSummary,
  isLiveTutorEligible,
} from "../lib/knowledge/runtime.ts";
import { parseGroundedSessionAction } from "../lib/session/grounded-contracts.ts";
import { executeGroundedSessionAction } from "../lib/session/grounded-runtime.ts";
import {
  INTERNAL_TEST_GATE_M01_A1,
  internalTestCacheIdentity,
  isInternalTestRenderAllowed,
} from "../lib/voice/internal-test-gate.ts";
import { buildVoiceCacheKey } from "../lib/voice/provider.ts";

const run = promisify(execFile);
const repoRoot = new URL("../", import.meta.url);

/** The commit INTERNAL-TEST-GATE-01 branched from (`exp/09a-m01a1-followup-alignment`). */
const GATE01_BASE_SHA = "cc45078ec9a3aff4256ae83cc8846f40b680b988";

const ELEVEN = {
  ELEVENLABS_API_KEY: "eleven-key",
  ELEVENLABS_VOICE_ID: "t9akNmCDhz230CEXOYmn",
  ELEVENLABS_MODEL_ID: "eleven_flash_v2_5",
};

/** The gate open for the one authorized slice. */
const GATE_ON = { ...ELEVEN, INTERNAL_TEST_GATE: INTERNAL_TEST_GATE_M01_A1 };

const AUDIO = new Uint8Array([73, 68, 51]);

function start(module_id = "M01", cefr_level = "A1", session_seed = "internal-test-gate-01") {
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

/** A complete, real six-round session for the given module/level. */
function fullSession(module_id = "M01", cefr_level = "A1", session_seed = "internal-test-gate-01") {
  let session = start(module_id, cefr_level, session_seed);
  for (let turn = 1; turn <= 6; turn += 1) session = submit(session, `Learner reply ${turn}.`);
  return session;
}

function groundedBody(session, turn_number) {
  return { mode: "grounded-session-turn", session, turn_number };
}

function post(handler, body) {
  return handler(new Request("http://localhost/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

/**
 * A handler with an injected fetcher. `itemEligibility` is deliberately NOT
 * injected by default: these tests must exercise the real, closed live-tutor
 * gate, so any 200 they observe came from the internal-test allowance alone.
 */
function harness(environment, extra = {}) {
  const calls = [];
  const handler = createTtsPostHandler({
    cache: new Map(),
    environment: async () => environment,
    fetcher: async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(AUDIO, { status: 200, headers: { "Content-Type": "audio/mpeg" } });
    },
    ...extra,
  });
  return { calls, handler };
}

async function source(path) {
  return readFile(new URL(path, repoRoot), "utf8");
}

/** Strip comments so a source scan asserts about code, not about prose. */
function codeOnly(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

// ---------------------------------------------------------------------------
// 1-2. Default OFF, and every non-authorized flag spelling stays OFF
// ---------------------------------------------------------------------------

test("with no gate configured, all six real M01/A1 rounds are 409 with zero provider calls", async () => {
  const session = fullSession();
  const { calls, handler } = harness(ELEVEN);

  for (let turn = 1; turn <= 6; turn += 1) {
    const response = await post(handler, groundedBody(session, turn));
    assert.equal(response.status, 409, `round ${turn} must stay closed by default`);
    assert.deepEqual(await response.json(), { error: "Voice content is not approved for live tutoring." });
    assert.equal(response.headers.get("x-internal-test-render"), null);
  }
  assert.equal(calls.length, 0, "a closed gate never reaches the provider");
});

test("every non-authorized INTERNAL_TEST_GATE value leaves the gate closed", async () => {
  const session = fullSession();
  const values = [
    "", " ", "true", "TRUE", "1", "yes", "on", "enabled",
    "M01", "A1", "M01-A2", "M02-A1", "M01_A1", "m01-a1", "M01-A1 ", " M01-A1",
    "M01-A1,M02-A2", "*", "all",
  ];

  for (const value of values) {
    const { calls, handler } = harness({ ...ELEVEN, INTERNAL_TEST_GATE: value });
    const response = await post(handler, groundedBody(session, 1));
    assert.equal(response.status, 409, `INTERNAL_TEST_GATE=${JSON.stringify(value)} must not open the gate`);
    assert.equal(calls.length, 0);
  }
});

test("the gate helper itself fails closed on value and on scope", () => {
  assert.equal(isInternalTestRenderAllowed({ module_id: "M01", cefr_level: "A1" }, {}), false);
  assert.equal(isInternalTestRenderAllowed({ module_id: "M01", cefr_level: "A1" }), false);
  for (const value of ["", "true", "1", "yes", "M01", "M01-A2", "m01-a1", "M01-A1 "]) {
    assert.equal(
      isInternalTestRenderAllowed({ module_id: "M01", cefr_level: "A1" }, { INTERNAL_TEST_GATE: value }),
      false,
      `${JSON.stringify(value)} must not open the gate`,
    );
  }
  const open = { INTERNAL_TEST_GATE: INTERNAL_TEST_GATE_M01_A1 };
  assert.equal(isInternalTestRenderAllowed({ module_id: "M01", cefr_level: "A1" }, open), true);
  for (const scope of [
    { module_id: "M01", cefr_level: "A2" },
    { module_id: "M02", cefr_level: "A1" },
    { module_id: "M02", cefr_level: "B1" },
  ]) {
    assert.equal(isInternalTestRenderAllowed(scope, open), false, `${scope.module_id}/${scope.cefr_level} is out of scope`);
  }
});

// ---------------------------------------------------------------------------
// 3. Scope lock: the open gate covers M01/A1 only
// ---------------------------------------------------------------------------

test("with the gate open, a reconciled session outside M01/A1 is still 409", async () => {
  for (const [module_id, cefr_level] of [["M02", "A1"], ["M01", "A2"], ["M02", "A2"], ["M03", "B1"]]) {
    const session = fullSession(module_id, cefr_level, "gate-scope-lock");
    const { calls, handler } = harness(GATE_ON);

    for (let turn = 1; turn <= 6; turn += 1) {
      const response = await post(handler, groundedBody(session, turn));
      assert.equal(response.status, 409, `${module_id}/${cefr_level} round ${turn} is out of the authorized slice`);
    }
    assert.equal(calls.length, 0, `${module_id}/${cefr_level} never reaches the provider`);
  }
});

// ---------------------------------------------------------------------------
// 4. Tampering is rejected before the allowance is ever considered
// ---------------------------------------------------------------------------

test("with the gate open, a snapshot relabelled as M01/A1 is 400, not an internal render", async () => {
  const foreign = fullSession("M02", "A2", "gate-tamper");
  const { calls, handler } = harness(GATE_ON);

  const tampered = [
    { ...foreign, module_id: "M01", cefr_level: "A1" },
    { ...foreign, module_id: "M01" },
    { ...foreign, cefr_level: "A1" },
  ];

  for (const session of tampered) {
    const response = await post(handler, groundedBody(session, 1));
    assert.equal(response.status, 400, "a relabelled snapshot must fail reconciliation before the gate is consulted");
    assert.deepEqual(await response.json(), { error: "Invalid voice request." });
    assert.equal(response.headers.get("x-internal-test-render"), null);
  }
  assert.equal(calls.length, 0);
});

test("with the gate open, a tampered M01/A1 tts_text is 400 and never spoken", async () => {
  const session = fullSession();
  const { calls, handler } = harness(GATE_ON);

  const tampered = {
    ...session,
    turns: session.turns.map((turn) => ({
      ...turn,
      coach_response: { ...turn.coach_response, tts_text: "attacker controlled speech" },
    })),
  };

  const response = await post(handler, groundedBody(tampered, 1));
  assert.equal(response.status, 400);
  assert.equal(calls.length, 0, "the internal-test allowance is not a bypass for tamper detection");
});

// ---------------------------------------------------------------------------
// 5-6, 12. The authorized internal render
// ---------------------------------------------------------------------------

test("with the gate open, a real M01/A1 turn renders exactly the server-derived tts_text once", async () => {
  const session = fullSession();

  for (let turn = 1; turn <= 6; turn += 1) {
    const { calls, handler } = harness(GATE_ON);
    const response = await post(handler, groundedBody(session, turn));

    assert.equal(response.status, 200, `round ${turn} must render under the allowance`);
    assert.match(response.headers.get("content-type") ?? "", /^audio\/mpeg\b/i);
    assert.equal(calls.length, 1, `round ${turn} calls the provider exactly once`);

    const sent = JSON.parse(calls[0].init.body);
    assert.equal(
      sent.text,
      session.turns[turn - 1].coach_response.tts_text,
      "the provider input is the server-rebuilt turn's tts_text, byte for byte",
    );
  }
});

test("an internal render is labelled X-Internal-Test-Render: 1 and Cache-Control: no-store", async () => {
  const session = fullSession();
  const { handler } = harness(GATE_ON);

  const response = await post(handler, groundedBody(session, 1));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-internal-test-render"), "1");
  assert.equal(response.headers.get("cache-control"), "no-store");

  // The marker is provenance only: no environment value or approval-state
  // internal is exposed anywhere in the response.
  const headerDump = [...response.headers].map(([key, value]) => `${key}:${value}`).join("\n");
  assert.doesNotMatch(headerDump, /INTERNAL_TEST_GATE|M01-A1|signed_off|eleven-key/);
});

test("a cached internal render keeps its provenance marker on the cache hit", async () => {
  const session = fullSession();
  const { calls, handler } = harness(GATE_ON);

  const first = await post(handler, groundedBody(session, 1));
  const second = await post(handler, groundedBody(session, 1));

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(calls.length, 1, "the second identical request is a cache hit");
  assert.equal(second.headers.get("x-internal-test-render"), "1");
  assert.equal(second.headers.get("cache-control"), "no-store");
});

// ---------------------------------------------------------------------------
// 10-11, 13. Cache isolation and production provenance
// ---------------------------------------------------------------------------

test("internal-test bytes are never served once the gate is closed again", async () => {
  const session = fullSession();
  const cache = new Map();
  let fetchCalls = 0;
  const fetcher = async () => {
    fetchCalls += 1;
    return new Response(AUDIO, { status: 200, headers: { "Content-Type": "audio/mpeg" } });
  };

  const open = createTtsPostHandler({ cache, environment: async () => GATE_ON, fetcher });
  const rendered = await post(open, groundedBody(session, 1));
  assert.equal(rendered.status, 200);
  assert.equal(rendered.headers.get("x-internal-test-render"), "1");
  assert.equal(fetchCalls, 1);
  assert.equal(cache.size, 1, "the internal render is cached under its own identity");

  // Same cache, same request, gate removed from the environment.
  const closed = createTtsPostHandler({ cache, environment: async () => ELEVEN, fetcher });
  const refused = await post(closed, groundedBody(session, 1));

  assert.equal(refused.status, 409, "a closed gate returns 409 even though internal-test bytes exist");
  assert.deepEqual(await refused.json(), { error: "Voice content is not approved for live tutoring." });
  assert.notEqual(refused.headers.get("content-type"), "audio/mpeg");
  assert.equal(fetchCalls, 1, "and no new provider call happens either");
});

test("the internal-test cache identity is namespaced away from the production identity", async () => {
  const session = fullSession();
  const cache = new Map();
  const handler = createTtsPostHandler({
    cache,
    environment: async () => GATE_ON,
    fetcher: async () => new Response(AUDIO, { status: 200, headers: { "Content-Type": "audio/mpeg" } }),
  });

  await post(handler, groundedBody(session, 1));
  const [internalKey] = [...cache.keys()];

  const productionIdentity = `grounded:${session.plan_id}:turn:1`;
  const internalIdentity = internalTestCacheIdentity(productionIdentity);
  const text = session.turns[0].coach_response.tts_text;

  assert.notEqual(internalIdentity, productionIdentity);
  assert.ok(internalIdentity.startsWith("internal-test:"), "internal renders carry an explicit namespace");
  assert.equal(internalKey, buildVoiceCacheKey(internalIdentity, text, "elevenlabs", GATE_ON));
  assert.notEqual(internalKey, buildVoiceCacheKey(productionIdentity, text, "elevenlabs", GATE_ON));

  // A production-eligible render of the same turn would look up a different
  // key, so it can never be served the internal-test bytes.
  assert.equal(cache.get(buildVoiceCacheKey(productionIdentity, text, "elevenlabs", GATE_ON)), undefined);
});

test("a production-eligible render carries no internal-test marker or namespace", async () => {
  const session = fullSession();
  const cache = new Map();
  const { calls, handler } = harness(ELEVEN, { cache, itemEligibility: () => true });

  const response = await post(handler, groundedBody(session, 1));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-internal-test-render"), null, "production output is never marked internal");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(calls.length, 1);

  for (const key of cache.keys()) {
    assert.ok(!key.startsWith("internal-test:"), "production audio is never stored in the internal-test namespace");
  }
});

// ---------------------------------------------------------------------------
// 14, 16. The request contract stays closed, the legacy path stays unchanged
// ---------------------------------------------------------------------------

test("an extra client key never activates the gate — it is a 400", async () => {
  const session = fullSession();
  const { calls, handler } = harness(GATE_ON);

  for (const extra of [
    { internal_test: true },
    { internal_test: "M01-A1" },
    { INTERNAL_TEST_GATE: "M01-A1" },
    { preview: true },
    { override: true },
    { allow: true },
    { skipEligibility: true },
    { text: "attacker text" },
    { tts_text: "attacker text" },
    { scriptId: "coffee-v1" },
  ]) {
    const response = await post(handler, { ...groundedBody(session, 1), ...extra });
    assert.equal(response.status, 400, `${Object.keys(extra)[0]} must be rejected, not honoured`);
    assert.deepEqual(await response.json(), { error: "Invalid voice request." });
  }
  assert.equal(calls.length, 0);
});

test("the legacy scriptId contract is unchanged with the gate open", async () => {
  const { calls, handler } = harness(GATE_ON);

  const ok = await post(handler, { scriptId: "coffee-v1" });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get("content-type") ?? "", /^audio\/mpeg\b/i);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.equal(ok.headers.get("x-internal-test-render"), null, "the legacy path is never an internal render");
  assert.equal(calls.length, 1);

  assert.equal((await post(handler, { scriptId: "does-not-exist" })).status, 400);
  assert.equal((await post(handler, { scriptId: "coffee-v1", voice: "x" })).status, 400);

  const { calls: invalidCalls, handler: invalidHandler } = harness({ ...GATE_ON, TTS_PROVIDER: "bogus" });
  const invalidProvider = await post(invalidHandler, { scriptId: "coffee-v1" });
  assert.equal(invalidProvider.status, 503, "an unrecognised provider still fails closed with the gate open");
  assert.equal(invalidCalls.length, 0);
});

test("an open gate does not weaken the fail-closed provider check for grounded requests", async () => {
  const session = fullSession();
  const { calls, handler } = harness({ ...GATE_ON, TTS_PROVIDER: "bogus" });

  const response = await post(handler, groundedBody(session, 1));
  assert.equal(response.status, 503);
  assert.equal(calls.length, 0);
});

// ---------------------------------------------------------------------------
// 7-9. Governance is untouched
// ---------------------------------------------------------------------------

test("the live-tutor governance summary is exactly unchanged", () => {
  const gate = getKnowledgeRuntimeSummary().live_tutor_gate;
  assert.equal(gate.signed_off_count, 0);
  assert.equal(gate.pending_native_review_count, 363);
  assert.equal(gate.blocked_count, 21);
  assert.equal(gate.live_tutor_enabled, false);
});

test("isLiveTutorEligible is still false for every item a real M01/A1 session speaks", () => {
  const session = fullSession();
  const ids = [...new Set(session.turns.flatMap((turn) => [
    ...turn.coach_response.used_target_item_ids,
    ...turn.coach_response.used_supporting_review_item_ids,
  ]))];
  assert.ok(ids.length > 0, "the session must actually use content");

  for (const id of ids) {
    const item = getItemById(id);
    assert.ok(item, `${id} must exist in the pack`);
    assert.equal(isLiveTutorEligible(item), false, `${id} must remain ineligible`);
  }
});

test("createLessonContext M01/A1 exposes no live-tutor-eligible item", () => {
  assert.deepEqual(createLessonContext("M01", "A1").live_tutor_eligible_item_ids, []);
});

// ---------------------------------------------------------------------------
// 17-19. The reviewed M01/A1 surfaces are untouched
// ---------------------------------------------------------------------------

test("the six EXP-09A M01/A1 spoken surfaces are byte-for-byte unchanged", () => {
  let session = start("M01", "A1", "M01-A1-default");
  for (let turn = 1; turn <= 6; turn += 1) session = submit(session, "Hello, I want to practice.");

  assert.deepEqual(session.turns.map((turn) => turn.coach_response.tts_text), [
    "Hello. My name is Amal.",
    "Good morning. I live in Riyadh.",
    "I am from Jeddah.",
    "Nice to meet you.",
    "please.",
    "Nice to meet you, Faisal. Where are you from?",
  ]);
});

test("the EXP-09 Arabic surfaces and the EXP-09A follow-up alignment are unchanged", () => {
  let session = start("M01", "A1", "M01-A1-default");
  for (let turn = 1; turn <= 6; turn += 1) session = submit(session, "Hello, I want to practice.");

  assert.deepEqual(session.turns.map((turn) => turn.coach_response.coach_text), [
    "الدور 1: خلنا نتدرب على الحوار: Hello. My name is Amal.",
    "الدور 2: خلنا نتدرب على العبارة: Good morning. I live in Riyadh. يعني صباح الخير. أسكن في الرياض.",
    "الدور 3: خلنا نتدرب على كلمة from، ومعناها من.",
    "الدور 4: خلنا ننتبه لنقطة بسيطة: Nice to meet with you. → Nice to meet you. الفعل meet في معنى التعارف يأخذ مفعولًا مباشرًا بلا حرف جر. إضافة with تنقل تركيب «يتقابل مع» العربي حرفيًا.",
    "الدور 5: خلنا نتدرب على نطق كلمة please.",
    "الدور 6: خلنا نتدرب على الحوار: Nice to meet you, Faisal. Where are you from?",
  ]);

  assert.deepEqual(session.turns.map((turn) => turn.coach_response.follow_up_question), [
    'You hear: "Hello. My name is Amal." What do you say next?',
    'You hear: "Good morning. I live in Riyadh." Now say it back.',
    'You hear: "I am from Jeddah." Now say it back.',
    'You hear: "Nice to meet you." Now say it back.',
    'Now say "please" again, clearly.',
    null,
  ]);
});

// ---------------------------------------------------------------------------
// Static safety
// ---------------------------------------------------------------------------

test("the internal-test helper imports no knowledge or session module", async () => {
  const text = await source("lib/voice/internal-test-gate.ts");
  assert.doesNotMatch(text, /from\s+["'][^"']*\/knowledge\//, "it must not import the knowledge layer");
  assert.doesNotMatch(text, /from\s+["'][^"']*\/session\//, "it must not import the session layer");
  assert.doesNotMatch(text, /^\s*import\s/m, "it needs no imports at all");
});

test("the internal-test helper never touches item ids or approval state", async () => {
  const code = codeOnly(await source("lib/voice/internal-test-gate.ts"));
  for (const forbidden of [
    /KnowledgeItem/, /item_id/, /getItemById/, /isLiveTutorEligible/,
    /signed_off/, /live_tutor/, /pending_native_review/, /runtime_status/,
    /eligib/i, /approv/i,
  ]) {
    assert.doesNotMatch(code, forbidden, `the helper must not reference ${forbidden}`);
  }
});

test("no competing production eligibility gate exists in the voice layer", async () => {
  for (const file of ["lib/voice/internal-test-gate.ts", "lib/voice/grounded.ts", "app/api/tts/route.ts"]) {
    const code = codeOnly(await source(file));
    assert.doesNotMatch(
      code,
      /function\s+\w*(Eligible|Eligibility|SignedOff|Approved)\w*\s*\(/,
      `${file} must not define a second eligibility policy`,
    );
  }
  // `isLiveTutorEligible` is imported from the single source of truth, never redefined.
  const grounded = await source("lib/voice/grounded.ts");
  assert.match(grounded, /import \{ getItemById, isLiveTutorEligible \} from "\.\.\/knowledge\/runtime\.ts";/);
  assert.doesNotMatch(grounded, /function isLiveTutorEligible/);
});

test("the INT-P03 item-wise guard extends to the internal-test helper", async () => {
  // The same assertion INT-P03 made over the bridge and the route, now covering
  // the new file too: nothing on this path may consult the global gate summary.
  for (const file of ["lib/voice/grounded.ts", "app/api/tts/route.ts", "lib/voice/internal-test-gate.ts"]) {
    const text = await source(file);
    assert.doesNotMatch(text, /live_tutor_enabled|getLiveTutorGateSummary/, `${file} must stay item-wise`);
  }
});

test("no client-controlled path can reach the internal-test flag", async () => {
  const route = await source("app/api/tts/route.ts");
  const grounded = await source("lib/voice/grounded.ts");

  // The flag is only ever read off the server environment object.
  for (const [name, text] of [["route", route], ["grounded", grounded]]) {
    assert.doesNotMatch(
      codeOnly(text),
      /record\.INTERNAL_TEST_GATE|record\.internal_test|record\.preview|record\.override/,
      `${name} must not read an internal-test hint from the request body`,
    );
    assert.doesNotMatch(codeOnly(text), /skipEligibility/, `${name} must expose no eligibility bypass field`);
  }

  // The grounded request contract is still exactly three keys.
  assert.match(grounded, /const GROUNDED_TTS_REQUEST_KEYS = \["mode", "session", "turn_number"\] as const;/);

  // The route hands the resolver the environment it read, not the request.
  assert.match(route, /internalTestEnvironment: voiceEnvironment,/);
});

// ---------------------------------------------------------------------------
// 20. No live provider or network access from this suite
// ---------------------------------------------------------------------------

test("this suite opens no raw network client", async () => {
  const text = await source("tests/internal-test-gate-m01a1.test.mjs");

  // Every token is assembled at runtime so this scanner, which scans its own
  // source text, cannot match itself and pass vacuously. Same idiom as
  // `tts-transport-isolation.test.mjs`.
  const node = "node:";
  const dot = "\\.";
  const rawClient = new RegExp(
    ["un" + "dici", `${node}https`, `${node}http\\b`, `${node}net\\b`, "new We" + "bSocket"].join("|"),
  );
  const realEndpoint = new RegExp(
    [`api${dot}eleven` + `labs${dot}io`, `api${dot}fi` + `sh${dot}audio`].join("|"),
  );

  assert.doesNotMatch(text, rawClient, "this suite must open no raw network client");
  assert.doesNotMatch(text, realEndpoint, "no real provider endpoint may appear in this suite");
  assert.doesNotMatch(
    text,
    /^\s*(?:const|let)\s+\w+\s*=\s*await\s+fetch\(/m,
    "this suite must not call fetch directly",
  );
});

// ---------------------------------------------------------------------------
// Branch isolation
// ---------------------------------------------------------------------------

test("INTERNAL-TEST-GATE-01 changes no content pack, knowledge runtime, coach, or session file", async () => {
  const { stdout } = await run("git", ["diff", "--name-only", GATE01_BASE_SHA], { cwd: repoRoot });
  const changed = stdout.split("\n").map((line) => line.trim()).filter(Boolean);
  assert.ok(changed.length > 0, "the isolation check must actually see this stage's changes");

  const forbidden = [
    "knowledge/", "lib/knowledge/", "lib/coach/", "lib/session/", "lib/fish/", "lib/speech/",
    "app/api/coach/", "app/api/session/", "app/api/knowledge/", "app/api/stt/", "app/page.tsx",
    "scripts/", "package.json", "package-lock.json", "tsconfig.json", ".gitattributes",
  ];
  const allowed = ["lib/voice/", "app/api/tts/", "tests/", "docs/", ".env.example"];

  for (const file of changed) {
    assert.ok(
      !forbidden.some((prefix) => file === prefix || file.startsWith(prefix)),
      `INTERNAL-TEST-GATE-01 must not modify ${file}`,
    );
    assert.ok(
      allowed.some((prefix) => file === prefix || file.startsWith(prefix)),
      `INTERNAL-TEST-GATE-01 changed ${file}, which is outside its declared scope`,
    );
  }
});
