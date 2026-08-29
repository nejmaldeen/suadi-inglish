import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import test from "node:test";
import { promisify } from "node:util";

import { createTtsPostHandler } from "../app/api/tts/route.ts";
import { MAX_GROUNDED_HISTORY_TEXT_LENGTH } from "../lib/coach/grounded-contracts.ts";
import { CEFR_LEVELS, MODULE_IDS } from "../lib/knowledge/contracts.ts";
import { getKnowledgeRuntimeSummary } from "../lib/knowledge/runtime.ts";
import { MAX_GROUNDED_SESSION_TURNS } from "../lib/session/grounded-contracts.ts";
import { executeGroundedSessionAction } from "../lib/session/grounded-runtime.ts";

const run = promisify(execFile);
const repoRoot = new URL("../", import.meta.url);

/** The commit EXP-09 branched from (`int/p03-grounded-dynamic-tts-bridge`). */
const EXP09_BASE_SHA = "9325f1ff4a80bc3b134005967ee055c7db6b00ee";

const ARABIC = /[؀-ۿ]/;

/**
 * Saudi Tutor Style Pack v1 §F (RED). Bare `غلط` / `خطأ` aimed at the learner's answer, hype
 * vocatives, and influencer superlatives. The *noun* `الخطأ` inside a grammatical explanation
 * ("الخطأ في مطابقة الفعل للفاعل") is metalanguage, not feedback, so the pattern matches only the
 * feedback-shaped use: the bare word standing on its own.
 */
const RED_TUTOR_TOKENS = [
  /يا\s*وحش/,
  /يا\s*بطل/,
  /أسطورة/,
  /تاريخي/,
  /(?:^|[\s،؛:.!?])(?:غلط|خطأ)(?=[\s،؛.!?]|$)/,
];

/**
 * Masculine-singular imperatives that would address the learner as male. The tutor frame must use
 * a first-person-plural opener instead (`خلنا ن…`). Matched with an explicit leading boundary so
 * that `نتدرب` inside `خلنا نتدرب` is not mistaken for the imperative `تدرب`.
 */
const MASCULINE_IMPERATIVE =
  /(?:^|[\s،؛:.!?"'«»])(?:تدرب|راجع|ركّز|ركز|ثبّت|ثبت|جرّب|جرب|أعد|كرّر|كرر|انطق|اكتب|استخدم|احذف|ضع|ابدأ)(?=[\s،؛:.!?]|$)/;

function playSession(module_id, cefr_level, session_seed, transcript = "Hello, I want to practice.") {
  let session = executeGroundedSessionAction({ action: "start", module_id, cefr_level, session_seed });
  for (let turn = 1; turn <= MAX_GROUNDED_SESSION_TURNS; turn += 1) {
    session = executeGroundedSessionAction({
      action: "submit_turn",
      session,
      expected_turn_number: turn,
      learner_transcript: transcript,
    });
  }
  return session;
}

function m01a1() {
  return playSession("M01", "A1", "M01-A1-default");
}

// ---------------------------------------------------------------------------
// The exact M01/A1 surfaces a founder reviews
// ---------------------------------------------------------------------------

test("the M01/A1 six-turn surfaces match the reviewed snapshot exactly", () => {
  const session = m01a1();
  assert.equal(session.plan_id, "lesson-M01-A1-9f8a2508");
  assert.equal(session.grounding_id, "grounding-lesson-M01-A1-9f8a2508");

  const expected = [
    {
      coach_text: "الدور 1: خلنا نتدرب على الحوار: Hello. My name is Amal.",
      tts_text: "Hello. My name is Amal.",
      follow_up_question: 'You hear: "Hello. My name is Amal." What do you say next?',
      used_target_item_ids: ["dialogue-m01-001"],
    },
    {
      coach_text: "الدور 2: خلنا نتدرب على العبارة: Good morning. I live in Riyadh. يعني صباح الخير. أسكن في الرياض.",
      tts_text: "Good morning. I live in Riyadh.",
      follow_up_question: 'You hear: "Nice to meet you, Faisal. Where are you from?" What do you say next?',
      used_target_item_ids: ["dialogue-m01-001", "phrase-m01-004"],
    },
    {
      coach_text: "الدور 3: خلنا نتدرب على كلمة from، ومعناها من.",
      tts_text: "I am from Jeddah.",
      follow_up_question: 'You hear: "I\'m from Jeddah, but I live in Riyadh now." What do you say next?',
      used_target_item_ids: ["dialogue-m01-001", "vocab-m01-010"],
    },
    {
      coach_text: "الدور 4: خلنا ننتبه لنقطة بسيطة: Nice to meet with you. → Nice to meet you. الفعل meet في معنى التعارف يأخذ مفعولًا مباشرًا بلا حرف جر. إضافة with تنقل تركيب «يتقابل مع» العربي حرفيًا.",
      tts_text: "Nice to meet you.",
      follow_up_question: 'You hear: "Thanks. See you in class tomorrow." What do you say next?',
      used_target_item_ids: ["dialogue-m01-001", "error-m01-003"],
    },
    {
      coach_text: "الدور 5: خلنا نتدرب على نطق كلمة please.",
      tts_text: "please.",
      follow_up_question: 'You hear: "Hello. My name is Amal." What do you say next?',
      used_target_item_ids: ["dialogue-m01-001", "pronunciation-m01-001"],
    },
    {
      coach_text: "الدور 6: خلنا نتدرب على الحوار: Nice to meet you, Faisal. Where are you from?",
      tts_text: "Nice to meet you, Faisal. Where are you from?",
      follow_up_question: null,
      used_target_item_ids: ["dialogue-m01-001"],
    },
  ];

  assert.equal(session.turns.length, expected.length);
  session.turns.forEach((turn, index) => {
    const actual = turn.coach_response;
    assert.equal(actual.coach_text, expected[index].coach_text, `turn ${index + 1} coach_text`);
    assert.equal(actual.tts_text, expected[index].tts_text, `turn ${index + 1} tts_text`);
    assert.equal(actual.follow_up_question, expected[index].follow_up_question, `turn ${index + 1} follow-up`);
    assert.deepEqual(actual.used_target_item_ids, expected[index].used_target_item_ids, `turn ${index + 1} ids`);
    assert.deepEqual(actual.used_supporting_review_item_ids, [], `turn ${index + 1} review ids`);
    assert.equal(actual.correction, null, `turn ${index + 1} correction`);
  });
});

test("EXP-09 leaves every M01/A1 spoken surface byte-identical to the EXP-08A.2 inventory", () => {
  // The six spoken surfaces EXP-08A.2 established. This stage is a tutor-language change, not a
  // content change: if any of these six moves, the change escaped its scope.
  assert.deepEqual(m01a1().turns.map(({ coach_response }) => coach_response.tts_text), [
    "Hello. My name is Amal.",
    "Good morning. I live in Riyadh.",
    "I am from Jeddah.",
    "Nice to meet you.",
    "please.",
    "Nice to meet you, Faisal. Where are you from?",
  ]);
});

test("the M01/A1 A1 teaching intent is preserved: level, dialogue, and grounded ids are unchanged", () => {
  const session = m01a1();
  assert.equal(session.cefr_level, "A1");
  assert.deepEqual(session.used_target_item_ids, [
    "dialogue-m01-001",
    "error-m01-003",
    "phrase-m01-004",
    "pronunciation-m01-001",
    "vocab-m01-010",
  ]);
  // Every turn stays anchored in the same primary dialogue, and no supporting review is promoted.
  for (const { coach_response } of session.turns) {
    assert.ok(coach_response.used_target_item_ids.includes("dialogue-m01-001"));
    assert.deepEqual(coach_response.used_supporting_review_item_ids, []);
  }
});

test("the M01/A1 review summary is gender-neutral, warm, and still evidence-bound", () => {
  const summary = m01a1().final_summary;
  assert.ok(summary);
  assert.equal(summary.summary_ar, "خلّصنا جلسة نصية من 6 أدوار، وتدرّبنا على 5 أهداف أساسية دون تصحيحات فعلية.");
  assert.deepEqual(summary.strengths, [
    "أكملنا 6 أدوار نصية مرتكزة على خطة الدرس.",
    "تدرّبنا على 5 من الأهداف الأساسية المستخدمة في الجلسة.",
    "ما ظهرت في الأدوار أخطاء تطابق أدلة التصحيح المعتمدة المتاحة.",
  ]);
  assert.equal(summary.next_focus.guidance_ar, "خلنا نركز المرة الجاية على كلمة city، ومعناها مدينة.");
  assert.deepEqual(summary.next_focus.item_ids, ["vocab-m01-012"]);
  // EXP-06E's guarantee that this is not a pronunciation score is untouched.
  assert.equal(summary.pronunciation_score, null);
  assert.match(summary.score_note_ar, /ليست Pronunciation Score/);
});

// ---------------------------------------------------------------------------
// Style-pack invariants across every module/level the runtime can produce
// ---------------------------------------------------------------------------

function everyContextRow() {
  const rows = [];
  for (const module_id of MODULE_IDS) {
    for (const cefr_level of CEFR_LEVELS) {
      const session = playSession(module_id, cefr_level, `${module_id}-${cefr_level}-style-audit`);
      for (const turn of session.turns) rows.push({ module_id, cefr_level, turn });
      rows.push({ module_id, cefr_level, summary: session.final_summary });
    }
  }
  return rows;
}

test("no Arabic ever reaches a spoken surface that is modelling English", () => {
  let checked = 0;
  for (const { module_id, cefr_level, turn } of everyContextRow()) {
    if (!turn) continue;
    checked += 1;
    assert.doesNotMatch(
      turn.coach_response.tts_text,
      ARABIC,
      `${module_id}/${cefr_level} turn ${turn.turn_number} put Arabic into tts_text`,
    );
  }
  assert.equal(checked, MODULE_IDS.length * CEFR_LEVELS.length * MAX_GROUNDED_SESSION_TURNS);
});

test("no RED Saudi tutor register reaches an Arabic learner surface", () => {
  for (const { module_id, cefr_level, turn, summary } of everyContextRow()) {
    const surfaces = turn
      ? [turn.coach_response.coach_text]
      : [summary.summary_ar, summary.next_focus.guidance_ar, ...summary.strengths];
    for (const surface of surfaces) {
      for (const pattern of RED_TUTOR_TOKENS) {
        assert.doesNotMatch(surface, pattern, `${module_id}/${cefr_level}: RED register in "${surface}"`);
      }
    }
  }
});

test("the Arabic tutor frame never assumes learner gender", () => {
  for (const { module_id, cefr_level, turn, summary } of everyContextRow()) {
    if (turn) {
      const text = turn.coach_response.coach_text;
      // The frame itself: turn marker plus a first-person-plural opener, never an imperative.
      assert.match(
        text,
        new RegExp(`^الدور ${turn.turn_number}: خلنا ن`),
        `${module_id}/${cefr_level} turn ${turn.turn_number} lost the gender-neutral frame: ${text}`,
      );
      continue;
    }
    for (const surface of [summary.summary_ar, summary.next_focus.guidance_ar, ...summary.strengths]) {
      assert.doesNotMatch(
        surface,
        MASCULINE_IMPERATIVE,
        `${module_id}/${cefr_level}: gendered imperative in "${surface}"`,
      );
    }
  }
});

test("a longer Arabic tutor line still fits the conversation-history bound", () => {
  // coach_text is fed back into the next turn's `conversation_history`, which caps each entry at
  // MAX_GROUNDED_HISTORY_TEXT_LENGTH. Embedding the Arabic explanation must not be able to break a
  // multi-turn session in any module/level, including turns that carry a correction and a review
  // note on top of the longest grammar explanation in the pack.
  for (const module_id of MODULE_IDS) {
    for (const cefr_level of CEFR_LEVELS) {
      const session = playSession(
        module_id,
        cefr_level,
        `${module_id}-${cefr_level}-length`,
        "I already finish the task.",
      );
      for (const turn of session.turns) {
        assert.ok(
          turn.coach_response.coach_text.length <= MAX_GROUNDED_HISTORY_TEXT_LENGTH,
          `${module_id}/${cefr_level} turn ${turn.turn_number} coach_text is ${turn.coach_response.coach_text.length} chars`,
        );
      }
    }
  }
});

test("the tutor line is deterministic: the same input replays to the same Arabic", () => {
  assert.deepEqual(
    m01a1().turns.map(({ coach_response }) => coach_response.coach_text),
    m01a1().turns.map(({ coach_response }) => coach_response.coach_text),
  );
});

// ---------------------------------------------------------------------------
// Governance is untouched
// ---------------------------------------------------------------------------

test("EXP-09 changes no live-tutor governance: the gate is still closed", () => {
  const gate = getKnowledgeRuntimeSummary().live_tutor_gate;
  assert.equal(gate.signed_off_count, 0);
  assert.equal(gate.live_tutor_enabled, false);
});

test("real M01/A1 grounded voice still fails closed with 409 and no provider call", async () => {
  const session = m01a1();
  const calls = [];
  const handler = createTtsPostHandler({
    cache: new Map(),
    environment: async () => ({
      ELEVENLABS_API_KEY: "eleven-key",
      ELEVENLABS_VOICE_ID: "voice",
      ELEVENLABS_MODEL_ID: "model",
    }),
    fetcher: async (url) => {
      calls.push(String(url));
      throw new Error("no provider call may happen for ineligible content");
    },
  });

  for (const turn_number of [1, 2, 3, 4, 5, 6]) {
    const response = await handler(new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "grounded-session-turn", session, turn_number }),
    }));
    assert.equal(response.status, 409, `turn ${turn_number} must stay ineligible`);
    assert.deepEqual(await response.json(), { error: "Voice content is not approved for live tutoring." });
  }
  assert.equal(calls.length, 0);
});

test("the legacy {scriptId} voice contract is unchanged by EXP-09", async () => {
  const calls = [];
  const handler = createTtsPostHandler({
    cache: new Map(),
    environment: async () => ({
      ELEVENLABS_API_KEY: "eleven-key",
      ELEVENLABS_VOICE_ID: "voice",
      ELEVENLABS_MODEL_ID: "model",
    }),
    fetcher: async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(new Uint8Array([73, 68, 51]), {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    },
  });
  const post = (body) => handler(new Request("http://localhost/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));

  const ok = await post({ scriptId: "coffee-v1" });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-type"), "audio/mpeg");
  assert.equal(calls.length, 1);
  assert.equal((await post({ scriptId: "coffee-v1", voice: "x" })).status, 400);
  assert.equal((await post({ scriptId: "nope" })).status, 400);
});

// ---------------------------------------------------------------------------
// Branch isolation
// ---------------------------------------------------------------------------

test("EXP-09 touches no content pack, knowledge runtime, voice layer, or shared config", async () => {
  const { stdout } = await run("git", ["diff", "--name-only", EXP09_BASE_SHA], { cwd: repoRoot });
  const changed = stdout.split("\n").map((line) => line.trim()).filter(Boolean);
  assert.ok(changed.length > 0, "the isolation check must actually see the EXP-09 changes");

  const forbidden = [
    "knowledge/",
    "lib/knowledge/",
    "lib/voice/",
    "lib/fish/",
    "lib/speech/",
    "app/api/tts/",
    "app/api/coach/",
    "app/api/session/",
    "app/api/knowledge/",
    "app/api/stt/",
    "app/page.tsx",
    "scripts/",
    "package.json",
    "package-lock.json",
    "tsconfig.json",
    ".gitattributes",
    ".env.example",
  ];
  for (const file of changed) {
    assert.ok(
      !forbidden.some((prefix) => file === prefix || file.startsWith(prefix)),
      `EXP-09 must not modify ${file}`,
    );
  }
});
