import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const pageSource = await readFile(new URL("../app/exp-05/page.tsx", import.meta.url), "utf8");
const routeSource = await readFile(new URL("../app/api/fish/tts/audition/route.ts", import.meta.url), "utf8");

test("EXP-05 opens without Fish traffic and contains no Agent integration", () => {
  assert.doesNotMatch(pageSource + routeSource, /\/api\/fish\/session|AgentSession|agent-client|createFishAgentSession|sendUserMessage/);
  const cleanupEffect = pageSource.match(/useEffect\(\(\) => \(\) => \{[\s\S]*?\}, \[\]\);/)?.[0] ?? "";
  assert.ok(cleanupEffect, "mount effect must be cleanup-only");
  assert.doesNotMatch(cleanupEffect, /fetch\(|generateClip\(/);
  assert.equal((pageSource.match(/fetch\("\/api\/fish\/tts\/audition"/g) ?? []).length, 1);
});

test("EXP-05 supports up to six blind candidates with private setup names", () => {
  assert.match(pageSource, /const MAX_VOICES = 6/);
  for (const label of ["Voice A", "Voice B", "Voice C", "Voice D", "Voice E", "Voice F"]) {
    assert.ok(pageSource.includes(label), `missing ${label}`);
  }
  assert.match(pageSource, /الاسم التجريبي/);
  assert.match(pageSource, /Fish reference_id/);
  assert.equal(pageSource.includes("<h3>{candidate.privateName}</h3>"), false);
});

test("EXP-05 creates one guarded request per clip click with no retry or autoplay", () => {
  assert.match(pageSource, /runSingleFlight\(lock/);
  assert.match(pageSource, /JSON\.stringify\(\{ referenceId, scriptId \}\)/);
  assert.match(pageSource, /result\.status === "loading"/);
  assert.doesNotMatch(pageSource, /retry|polling|setInterval|autoplay/i);
  assert.match(pageSource, /توليد هذا المقطع/);
});

test("EXP-05 exposes the three independent tests and seven ten-point criteria", () => {
  for (const heading of ["اختبار العربية السعودية", "اختبار الإنجليزية الأمريكية", "اختبار الانتقال بين اللغتين"]) {
    assert.ok(pageSource.includes(heading), `missing ${heading}`);
  }
  const criteria = [
    "طبيعية العربية",
    "جودة اللهجة السعودية/الخليجية",
    "طبيعية الإنجليزية",
    "جودة النطق الأمريكي",
    "طبيعية الانتقال بين اللغتين",
    "الابتعاد عن الروبوتية",
    "ثبات الشخصية نفسها في اللغتين",
  ];
  for (const criterion of criteria) assert.ok(pageSource.includes(criterion), `missing ${criterion}`);
  assert.match(pageSource, /min="1"/);
  assert.match(pageSource, /max="10"/);
});

test("EXP-05 visibly fixes the requested model and sampling controls", () => {
  assert.match(pageSource, /FISH_AUDITION_MODEL/);
  assert.match(pageSource, /FISH_AUDITION_SETTINGS\.temperature/);
  assert.match(pageSource, /FISH_AUDITION_SETTINGS\.topP/);
  assert.match(pageSource, /FISH_AUDITION_SETTINGS\.speed/);
  assert.match(pageSource, /بلا emotion tags ولا Fish Agent/);
});
