import {
  MAX_GROUNDED_SESSION_REQUEST_BYTES,
  GroundedSessionValidationError,
  parseGroundedSessionAction,
} from "../../../../lib/session/grounded-contracts.ts";
import { executeGroundedSessionAction } from "../../../../lib/session/grounded-runtime.ts";

function errorResponse(status: number, code: string, message: string) {
  return Response.json({ code, error: message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function createGroundedSessionPostHandler() {
  return async function post(request: Request) {
    const contentType = request.headers.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      return errorResponse(415, "invalid_content_type", "A JSON grounded session request is required.");
    }
    const declaredSize = Number(request.headers.get("Content-Length"));
    if (Number.isFinite(declaredSize) && declaredSize > MAX_GROUNDED_SESSION_REQUEST_BYTES) {
      return errorResponse(413, "request_too_large", "The grounded session request is too large.");
    }

    let rawBody: string;
    try {
      rawBody = await request.text();
    } catch {
      return errorResponse(400, "invalid_request", "Invalid grounded session request.");
    }
    if (new TextEncoder().encode(rawBody).byteLength > MAX_GROUNDED_SESSION_REQUEST_BYTES) {
      return errorResponse(413, "request_too_large", "The grounded session request is too large.");
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return errorResponse(400, "invalid_request", "Invalid grounded session request.");
    }

    try {
      const action = parseGroundedSessionAction(parsedBody);
      const session = executeGroundedSessionAction(action);
      return Response.json(session, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    } catch (error) {
      if (error instanceof GroundedSessionValidationError) {
        return errorResponse(400, error.code, error.message);
      }
      return errorResponse(500, "session_failed", "Grounded session processing failed.");
    }
  };
}

export const POST = createGroundedSessionPostHandler();
