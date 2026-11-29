import type { AIProvider, GenerateJSONRequest, GenerateJSONResult } from "@/lib/ai/types";

/**
 * Ordered provider chain: the primary engine is tried first; ANY failure
 * (rate limit, daily quota, outage, timeout) hands the same request to the
 * next provider. The error from the LAST provider is what callers see, so
 * user-facing messages stay accurate ("quota exhausted" only when EVERY
 * engine is exhausted).
 */
export class FailoverProvider implements AIProvider {
  readonly name = "failover";

  constructor(private providers: AIProvider[]) {}

  async generateJSON<T>(req: GenerateJSONRequest): Promise<GenerateJSONResult<T>> {
    let lastError: unknown;
    for (const provider of this.providers) {
      try {
        return await provider.generateJSON<T>(req);
      } catch (err) {
        lastError = err;
        console.warn(
          `[ai] engine "${provider.name}" unavailable — trying backup:`,
          (err instanceof Error ? err.message : String(err)).slice(0, 200),
        );
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
}
