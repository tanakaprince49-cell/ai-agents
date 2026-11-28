import { env } from "@/lib/env";
import type { LeadSearchProvider } from "@/lib/leads/types";
import { MockLeadSearchProvider } from "@/lib/leads/mock-search-provider";
import { SerperLeadSearchProvider } from "@/lib/leads/serper-provider";

/**
 * Pluggable lead-source registry.
 * - "serper"  -> Google results via serper.dev (free-tier API key) — PRODUCTION
 * - "mock"    -> built-in sample prospects — LOCAL DEVELOPMENT ONLY
 * - "auto"    -> serper when a key is configured; otherwise fails loudly with
 *                setup instructions (never silently fake leads in production).
 * Add your own provider (Google Places, Apollo, directories) by implementing
 * LeadSearchProvider and registering it here.
 */
export function getLeadSearchProvider(): LeadSearchProvider {
  const mode = env.leadSearchProvider;
  if (mode === "mock") return new MockLeadSearchProvider();
  if (mode === "serper" || mode === "auto") {
    if (!env.serperApiKey) {
      throw new Error(
        "No lead search provider configured. PRODUCTION discovery requires SERPER_API_KEY (free: 2500 searches at https://serper.dev). For local development only, set LEAD_SEARCH_PROVIDER=mock.",
      );
    }
    return new SerperLeadSearchProvider();
  }
  throw new Error(`Unknown LEAD_SEARCH_PROVIDER "${mode}" (use "auto", "serper" or "mock")`);
}

/** Display-safe provider name for UI badges — never throws. */
export function leadSearchProviderName(): string {
  const mode = env.leadSearchProvider;
  if (mode === "mock") return "mock (dev)";
  if (env.serperApiKey) return "serper";
  return "not configured — add SERPER_API_KEY";
}
