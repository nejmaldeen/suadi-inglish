/**
 * INT-P03 — the grounded dynamic TTS bridge.
 *
 * This module turns a client-supplied `GroundedLearningSession` snapshot plus
 * a `turn_number` into the exact server-derived text `/api/tts` may hand to a
 * voice provider. It never accepts text from the caller: the snapshot is
 * rebuilt server-side via `reconcileSessionSnapshot`, and the spoken text and
 * the knowledge ids it depends on come only from that rebuilt state.
 *
 * Import direction: voice -> session -> knowledge. This file must never be
 * imported by `lib/session/**` or `lib/coach/**`.
 */
import { getItemById, isLiveTutorEligible } from "../knowledge/runtime.ts";
import {
  internalTestCacheIdentity,
  isInternalTestRenderAllowed,
  type InternalTestGateEnvironment,
} from "./internal-test-gate.ts";
import {
  parseGroundedSessionSnapshot,
  MAX_GROUNDED_SESSION_TURNS,
} from "../session/grounded-contracts.ts";
import { reconcileSessionSnapshot } from "../session/grounded-runtime.ts";

export const GROUNDED_TTS_MODE = "grounded-session-turn" as const;
export const MAX_GROUNDED_TTS_TEXT_LENGTH = 600;

const GROUNDED_TTS_REQUEST_KEYS = ["mode", "session", "turn_number"] as const;

export interface GroundedTtsRequestShape {
  mode: typeof GROUNDED_TTS_MODE;
  session: unknown;
  turn_number: number;
}

export type GroundedTtsFailureKind = "invalid" | "ineligible";

export class GroundedTtsError extends Error {
  readonly kind: GroundedTtsFailureKind;

  constructor(kind: GroundedTtsFailureKind, message: string) {
    super(message);
    this.name = "GroundedTtsError";
    this.kind = kind;
  }
}

/**
 * Per-item eligibility check. Production always uses `defaultItemEligibility`
 * (`getItemById` + `isLiveTutorEligible`, no redefined policy); tests may
 * inject a resolver to prove the success path without live content signoff.
 */
export type ItemEligibilityResolver = (id: string) => boolean;

const defaultItemEligibility: ItemEligibilityResolver = (id) => {
  const item = getItemById(id);
  return item !== undefined && isLiveTutorEligible(item);
};

export interface ResolvedGroundedTts {
  text: string;
  cacheIdentity: string;
  /**
   * True only when canonical eligibility failed and the server-side
   * internal-test allowance covered this reconciled scope. Never a claim that
   * the content is approved — it marks audio the caller must namespace and
   * label as an internal render.
   */
  internalTestRender: boolean;
}

export interface GroundedTtsResolutionOptions {
  /** Test-only override; production always defaults to the live-tutor gate. */
  itemEligibility?: ItemEligibilityResolver;
  /**
   * Server environment carrying `INTERNAL_TEST_GATE`. Absent means the gate is
   * closed, so omitting it keeps the historical fail-closed behaviour exactly.
   */
  internalTestEnvironment?: InternalTestGateEnvironment;
}

/** Strict shape check for the discriminated union's grounded branch. */
export function parseGroundedTtsRequestShape(value: Record<string, unknown>): GroundedTtsRequestShape {
  const keys = Object.keys(value);
  if (
    keys.length !== GROUNDED_TTS_REQUEST_KEYS.length ||
    !GROUNDED_TTS_REQUEST_KEYS.every((key) => keys.includes(key))
  ) {
    throw new GroundedTtsError("invalid", "Invalid voice request.");
  }
  if (
    !Number.isInteger(value.turn_number) ||
    Number(value.turn_number) < 1 ||
    Number(value.turn_number) > MAX_GROUNDED_SESSION_TURNS
  ) {
    throw new GroundedTtsError("invalid", "Invalid voice request.");
  }
  return {
    mode: GROUNDED_TTS_MODE,
    session: value.session,
    turn_number: Number(value.turn_number),
  };
}

/**
 * Steps 2-11 of the mandated grounded sequence: parse the snapshot, rebuild
 * it server-side, locate the requested turn, take its `tts_text` verbatim,
 * and gate every knowledge id that turn used behind the live-tutor policy.
 * Eligibility is checked before any cache or provider work happens — the
 * caller (`/api/tts`) must not read the cache or call the provider until this
 * returns.
 *
 * INTERNAL-TEST-GATE-01 adds exactly one narrow exception, after that verdict
 * and before any provider work: if the content is ineligible AND a server-side
 * internal-test allowance covers the reconciled `{module_id, cefr_level}`, the
 * render is permitted under a separate cache namespace and flagged as an
 * internal render. Nothing about eligibility itself changes.
 */
export function resolveGroundedTtsTurn(
  request: GroundedTtsRequestShape,
  options: GroundedTtsResolutionOptions = {},
): ResolvedGroundedTts {
  const itemEligibility = options.itemEligibility ?? defaultItemEligibility;
  let rebuilt;
  try {
    const session = parseGroundedSessionSnapshot(request.session);
    rebuilt = reconcileSessionSnapshot(session);
  } catch {
    throw new GroundedTtsError("invalid", "Invalid voice request.");
  }

  const turn = rebuilt.turns.find((candidate) => candidate.turn_number === request.turn_number);
  if (!turn) throw new GroundedTtsError("invalid", "Invalid voice request.");

  const text = turn.coach_response.tts_text;
  if (typeof text !== "string" || !text.trim() || text.length > MAX_GROUNDED_TTS_TEXT_LENGTH) {
    throw new GroundedTtsError("invalid", "Invalid voice request.");
  }

  const usedIds = uniqueSorted([
    ...turn.coach_response.used_target_item_ids,
    ...turn.coach_response.used_supporting_review_item_ids,
  ]);

  // Canonical eligibility, evaluated exactly as before: every id this turn
  // speaks must pass `isLiveTutorEligible`. This remains the only production
  // truth, and the internal-test allowance below cannot change its verdict.
  const eligible = usedIds.every((id) => itemEligibility(id));
  const identity = `grounded:${rebuilt.plan_id}:turn:${request.turn_number}`;

  if (eligible) {
    // Production path, untouched. The internal-test gate is not even consulted.
    return { text, cacheIdentity: identity, internalTestRender: false };
  }

  // Ineligible content. The answer is 409 — unless an explicit server-side
  // internal-test allowance covers this reconciled scope. The module/level
  // come from `rebuilt`, the server's own reconstruction, never from the
  // client's claim: a tampered snapshot has already failed above.
  const internalTestAllowed = isInternalTestRenderAllowed(
    { module_id: rebuilt.module_id, cefr_level: rebuilt.cefr_level },
    options.internalTestEnvironment,
  );
  if (!internalTestAllowed) {
    throw new GroundedTtsError("ineligible", "Voice content is not approved for live tutoring.");
  }

  return {
    text,
    // Namespaced so internal-test bytes can never be served to, or reused by,
    // a production-eligible request.
    cacheIdentity: internalTestCacheIdentity(identity),
    internalTestRender: true,
  };
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}
