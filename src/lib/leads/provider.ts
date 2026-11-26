import { env } from "@/lib/env";
import type { LeadSearchProvider } from "@/lib/leads/types";
import { MockLeadSearchProvider } from "@/lib/leads/mock-search-provider";
import { SerperLeadSearchProvider } from "@/lib/leads/serper-provider";

/**
 * Pluggable lead-source registry.
 * - "mock"    -> built-in realistic sample prospects (zero cost, instant)
 * - "serper"  -> Google results via serper.dev (optional free-tier API key)
 * - "auto"    -> serper if a key is configured, otherwise mock
 * Add your own provider (Google Places, Apollo, directories) by implementing
 * LeadSearchProvider and registering it here.
 */
export function getLeadSearchProvider(): LeadSearchProvider {
  const mode = env.leadSearchProvider;
  if (mode === "mock") return new MockLeadSearchProvider();
  if (mode === "serper") return new SerperLeadSearchProvider();
  return env.serperApiKey ? new SerperLeadSearchProvider() : new MockLeadSearchProvider();
}

export function leadSearchProviderName(): string {
  return getLeadSearchProvider().name;
}
