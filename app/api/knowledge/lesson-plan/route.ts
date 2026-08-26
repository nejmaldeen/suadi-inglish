import { createCoachGroundingContext, runDeterministicMockCoach } from "../../../../lib/coach/grounding.ts";
import { isCefrLevel, isModuleId } from "../../../../lib/knowledge/contracts.ts";
import type { LessonPlanInput, LessonPlanResponse, PedagogicalLessonPlan } from "../../../../lib/knowledge/pedagogy-contracts.ts";
import { createPedagogicalLessonPlan, PedagogyValidationError } from "../../../../lib/knowledge/pedagogy.ts";

const MAX_LESSON_PLAN_REQUEST_BYTES = 4_096;
type Composer = (input: LessonPlanInput) => PedagogicalLessonPlan;

export function createLessonPlanPostHandler(dependencies: { compose?: Composer } = {}) {
  const compose = dependencies.compose ?? createPedagogicalLessonPlan;
  return async function POST(request: Request): Promise<Response> {
    if (request.headers.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      return errorResponse(415, "invalid_content_type", "A JSON lesson-plan request is required.");
    }
    let text: string;
    try {
      text = await request.text();
    } catch {
      return errorResponse(400, "invalid_request", "Invalid lesson-plan request.");
    }
    if (new TextEncoder().encode(text).byteLength > MAX_LESSON_PLAN_REQUEST_BYTES) {
      return errorResponse(413, "request_too_large", "The lesson-plan request is too large.");
    }

    let input: LessonPlanInput;
    try {
      input = parseInput(JSON.parse(text));
      const plan = compose(input);
      const coachGrounding = createCoachGroundingContext(plan);
      const response: LessonPlanResponse = {
        plan,
        coach_grounding: coachGrounding,
        mock_coach_exchange: runDeterministicMockCoach(coachGrounding),
      };
      return Response.json(response, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      if (error instanceof PedagogyValidationError || error instanceof LessonPlanRequestError) {
        return errorResponse(400, "invalid_request", error.message);
      }
      return errorResponse(400, "invalid_request", "Invalid lesson-plan request.");
    }
  };
}

class LessonPlanRequestError extends Error {}
function parseInput(value: unknown): LessonPlanInput {
  if (!isRecord(value)) throw new LessonPlanRequestError("Request body must be an object.");
  const allowed = ["module_id", "target_cefr_level", "session_seed", "session_goal"];
  const keys = Object.keys(value);
  if (!keys.includes("module_id") || !keys.includes("target_cefr_level") || keys.some((key) => !allowed.includes(key))) {
    throw new LessonPlanRequestError("Expected module_id and target_cefr_level with optional session_seed and session_goal.");
  }
  if (typeof value.module_id !== "string" || !isModuleId(value.module_id) ||
      typeof value.target_cefr_level !== "string" || !isCefrLevel(value.target_cefr_level)) {
    throw new LessonPlanRequestError("module_id must be M01-M08 and target_cefr_level must be A1, A2, or B1.");
  }
  if (value.session_seed !== undefined &&
      (typeof value.session_seed !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(value.session_seed))) {
    throw new LessonPlanRequestError("session_seed must contain 1-64 safe characters.");
  }
  if (value.session_goal !== undefined &&
      (typeof value.session_goal !== "string" || value.session_goal.trim().length < 1 || value.session_goal.length > 80)) {
    throw new LessonPlanRequestError("session_goal must contain 1-80 characters.");
  }
  return {
    module_id: value.module_id,
    target_cefr_level: value.target_cefr_level,
    ...(typeof value.session_seed === "string" ? { session_seed: value.session_seed } : {}),
    ...(typeof value.session_goal === "string" ? { session_goal: value.session_goal } : {}),
  };
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ code, error: message }, { status, headers: { "Cache-Control": "no-store" } });
}
export const POST = createLessonPlanPostHandler();
