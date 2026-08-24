import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("EXP-04B source and reachable history contain no committed Fish secret", async () => {
  const files = [
    "app/exp-04b/page.tsx",
    "app/api/fish/tts/route.ts",
    "lib/fish/tts.ts",
    "tests/fish-tts.test.mjs",
    "tests/fish-experiment-04b.test.mjs",
    "app/exp-05/page.tsx",
    "app/api/fish/tts/audition/route.ts",
    "lib/fish/audition.ts",
    "lib/fish/audition-contracts.ts",
    "tests/fish-audition.test.mjs",
    "tests/fish-experiment-05.test.mjs",
  ];
  const source = (await Promise.all(files.map((file) => readFile(file, "utf8")))).join("\n");
  const history = execFileSync("git", ["log", "-p", "HEAD"], { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  const tracked = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split(/\r?\n/);
  const suspiciousAssignment = /FISH_API_KEY\s*=\s*["']?[A-Za-z0-9_-]{24,}/;
  const literalBearer = /Authorization\s*:\s*["']Bearer\s+[A-Za-z0-9_-]{24,}/;
  assert.equal(suspiciousAssignment.test(source), false);
  assert.equal(literalBearer.test(source), false);
  assert.equal(suspiciousAssignment.test(history), false);
  assert.equal(literalBearer.test(history), false);
  assert.equal(tracked.some((file) => /(^|\/)\.env\.local$/.test(file)), false);
});
