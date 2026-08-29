/**
 * INTERNAL-TEST-GATE-01 — a narrow, server-side permission to render audio for
 * one explicitly authorized internal slice.
 *
 * This is NOT eligibility. Live-tutor eligibility is decided exclusively by
 * `isLiveTutorEligible()` in `lib/knowledge/runtime.ts` (D-013), and nothing
 * here changes it, reads it, or stands in for it. This module answers one
 * question only: may the server render audio internally for a reconciled
 * `{ module_id, cefr_level }` scope, so the founder can run one monitored
 * internal voice test? Content approval is a separate, human question that
 * this file cannot answer and never claims to.
 *
 * Deliberate constraints, enforced by tests:
 * - no import from `lib/knowledge/**`, and no knowledge types
 * - it never sees a `KnowledgeItem` or an item id — only a module/level scope
 * - no client input reaches it: the value comes from the server environment
 * - it fails closed: anything but the exact authorized value is OFF
 */

/** The single environment variable that can open this gate. */
export const INTERNAL_TEST_GATE_ENV_KEY = "INTERNAL_TEST_GATE";

/**
 * The only accepted value, matched exactly. Not a boolean: a generic `true`
 * would grant every module/level at once, so the flag carries the scope it
 * authorizes and nothing else. Absent, empty, `true`, `1`, `yes`, `M01`,
 * `M01-A2` and every other spelling leave the gate closed.
 */
export const INTERNAL_TEST_GATE_M01_A1 = "M01-A1";

/**
 * Cache namespace for audio rendered under this allowance. Internal-test bytes
 * must never share a cache identity with production-eligible audio, in either
 * direction.
 */
export const INTERNAL_TEST_CACHE_NAMESPACE = "internal-test";

export interface InternalTestGateEnvironment {
  /** Server-side only. No request field maps to this, by design. */
  INTERNAL_TEST_GATE?: string;
}

/**
 * The scope to test, taken from the server-reconciled session — never from a
 * raw client claim. Plain strings, so this module stays free of knowledge and
 * session types.
 */
export interface InternalTestRenderScope {
  module_id: string;
  cefr_level: string;
}

/**
 * May the server render audio internally for this reconciled scope?
 *
 * Fail-closed and exact: the environment value is compared verbatim, with no
 * trimming, casing or truthiness coercion, and the scope must be the one that
 * value authorizes. Any mismatch is `false`.
 */
export function isInternalTestRenderAllowed(
  scope: InternalTestRenderScope,
  environment: InternalTestGateEnvironment = {},
): boolean {
  if (environment.INTERNAL_TEST_GATE !== INTERNAL_TEST_GATE_M01_A1) return false;
  return scope.module_id === "M01" && scope.cefr_level === "A1";
}

/** Cache identity for a render made under the allowance, namespaced away from production. */
export function internalTestCacheIdentity(identity: string): string {
  return `${INTERNAL_TEST_CACHE_NAMESPACE}:${identity}`;
}
