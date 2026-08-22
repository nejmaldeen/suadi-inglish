import {
  MAX_SESSION_SUMMARY_REQUEST_BYTES,
  SessionSummaryValidationError,
  parseSessionSummaryRequest,
} from "../../../lib/session-summary/contracts.ts";
import {
  SessionSummaryConfigurationError,
  SessionSummaryProviderError,
  SessionSummaryTimeoutError,
  type SessionSummaryEnvironment,
  type SessionSummaryFetcher,
} from "../../../lib/session-summary/gemini.ts";
import { generateSessionSummary } from "../../../lib/session-summary/service.ts";

async function readSessionSummaryEnvironment(): Promise<SessionSummaryEnvironment> {
  try {
    const workers = await import("cloudflare:workers");
    return workers.env as unknown as SessionSummaryEnvironment;
  } catch {
    return process.env as unknown as SessionSummaryEnvironment;
  }
}

function errorResponse(status: number, code: string, message: string) {
  return Response.json({ code, error: message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

type SessionSummaryHandlerDependencies = {
  environment?: () => Promise<SessionSummaryEnvironment>;
  fetcher?: SessionSummaryFetcher;
};

export function createSessionSummaryPostHandler(
  dependencies: SessionSummaryHandlerDependencies = {},
) {
  const environment = dependencies.environment ?? readSessionSummaryEnvironment;

  return async function post(request: Request) {
    const contentType = request.headers.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      return errorResponse(415, "invalid_content_type", "A JSON session summary request is required.");
    }

    const declaredSize = Number(request.headers.get("Content-Length"));
    if (Number.isFinite(declaredSize) && declaredSize > MAX_SESSION_SUMMARY_REQUEST_BYTES) {
      return errorResponse(413, "request_too_large", "The session summary request is too large.");
    }

    let rawBody: string;
    try {
      rawBody = await request.text();
    } catch {
      return errorResponse(400, "invalid_request", "Invalid session summary request.");
    }
    if (new TextEncoder().encode(rawBody).byteLength > MAX_SESSION_SUMMARY_REQUEST_BYTES) {
      return errorResponse(413, "request_too_large", "The session summary request is too large.");
    }

    let summaryRequest;
    try {
      summaryRequest = parseSessionSummaryRequest(JSON.parse(rawBody));
    } catch (error) {
      if (error instanceof SessionSummaryValidationError) {
        return errorResponse(400, error.code, error.message);
      }
      return errorResponse(400, "invalid_request", "Invalid session summary request.");
    }

    try {
      const result = await generateSessionSummary(
        summaryRequest,
        await environment(),
        dependencies.fetcher,
      );
      return Response.json(result, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    } catch (error) {
      if (error instanceof SessionSummaryConfigurationError) {
        return errorResponse(503, "service_unavailable", "Session summary service is unavailable.");
      }
      if (error instanceof SessionSummaryTimeoutError) {
        return errorResponse(504, "provider_timeout", "Session summary generation timed out.");
      }
      if (error instanceof SessionSummaryProviderError) {
        return errorResponse(502, "provider_failed", "Session summary generation failed.");
      }
      return errorResponse(502, "provider_failed", "Session summary generation failed.");
    }
  };
}

export const POST = createSessionSummaryPostHandler();
