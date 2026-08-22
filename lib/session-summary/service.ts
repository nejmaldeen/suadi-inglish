import type { SessionSummaryRequest } from "./contracts.ts";
import {
  generateSessionSummaryWithGemini,
  type SessionSummaryEnvironment,
  type SessionSummaryFetcher,
} from "./gemini.ts";

export function generateSessionSummary(
  request: SessionSummaryRequest,
  environment: SessionSummaryEnvironment,
  fetcher?: SessionSummaryFetcher,
) {
  return generateSessionSummaryWithGemini(request, environment, fetcher);
}
