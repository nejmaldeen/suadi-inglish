import { isCefrLevel, isModuleId } from "@/lib/knowledge/contracts";
import { createLessonContext } from "@/lib/knowledge/runtime";

export function createLessonContextGetHandler() {
  return async function GET(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const keys = [...url.searchParams.keys()];
    const moduleValues = url.searchParams.getAll("module_id");
    const levelValues = url.searchParams.getAll("cefr_level");
    const hasUnexpectedKeys = keys.some((key) => key !== "module_id" && key !== "cefr_level");

    if (hasUnexpectedKeys || moduleValues.length !== 1 || levelValues.length !== 1) {
      return invalidRequest("Expected exactly one module_id and one cefr_level query parameter.");
    }

    const moduleId = moduleValues[0];
    const cefrLevel = levelValues[0];
    if (!isModuleId(moduleId) || !isCefrLevel(cefrLevel)) {
      return invalidRequest("module_id must be M01-M08 and cefr_level must be A1, A2, or B1.");
    }

    return Response.json(createLessonContext(moduleId, cefrLevel), {
      headers: { "Cache-Control": "no-store" },
    });
  };
}

function invalidRequest(message: string): Response {
  return Response.json({ error: "invalid_request", message }, { status: 400 });
}

export const GET = createLessonContextGetHandler();
