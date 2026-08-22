import {
  createFishAgentSession,
  FishConfigurationError,
  FishProviderError,
  type FishEnvironment,
  type FishFetcher,
} from "../../../../lib/fish/adapter.ts";

async function readFishEnvironment(): Promise<FishEnvironment> {
  try {
    const workers = await import("cloudflare:workers");
    return workers.env as unknown as FishEnvironment;
  } catch {
    return process.env as unknown as FishEnvironment;
  }
}

function errorResponse(status: number, code: string, message: string) {
  return Response.json({ code, error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

type FishSessionHandlerDependencies = {
  environment?: () => Promise<FishEnvironment>;
  fetcher?: FishFetcher;
};

export function createFishSessionPostHandler(dependencies: FishSessionHandlerDependencies = {}) {
  const environment = dependencies.environment ?? readFishEnvironment;

  return async function post() {
    const startedAt = performance.now();
    try {
      const sessionToken = await createFishAgentSession(
        await environment(),
        dependencies.fetcher,
      );
      return Response.json(
        { sessionToken, serverMs: Math.round(performance.now() - startedAt) },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    } catch (error) {
      if (error instanceof FishConfigurationError) {
        return errorResponse(503, "service_unavailable", "Fish Agent is unavailable.");
      }
      if (error instanceof FishProviderError) {
        return errorResponse(502, "provider_failed", "Fish Agent session failed.");
      }
      return errorResponse(500, "internal_error", "Fish Agent session failed.");
    }
  };
}

export const POST = createFishSessionPostHandler();
