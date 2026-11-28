import { env } from "@/lib/env";
import type { LeadSearchProvider } from "@/lib/leads/types";
import { SerperLeadSearchProvider } from "@/lib/leads/serper-provider";

/**
 * Pluggable lead-source registry (production).
 * - "serper" / "auto" -> Google results via serper.dev. Requires SERPER_API_KEY
 *   (free: 2500 searches at https://serper.dev). Fails loudly when missing —
 *   the app never fabricates prospects.
 * Add your own provider (Google Places, Apollo, directories) by implementing
 * LeadSearchProvider and registering it here.
 */
export function getLeadSearchProvider(): LeadSearchProvider {
  const mode = env.leadSearchProvider;
  if (mode === "serper" || mode === "auto") {
    if (!env.serperApiKey) {
      throw new Error(
        "Lead discovery requires SERPER_API_KEY. Get a free key (2,500 searches) at https://serper.dev and add it to your environment variables.",
      );
    }
    return new SerperLeadSearchProvider();
  }
  throw new Error(`Unknown LEAD_SEARCH_PROVIDER "${mode}" (use "auto" or "serper")`);
}

/** Display-safe provider name for UI badges — never throws. */
export function leadSearchProviderName(): string {
  if (env.serperApiKey) return "serper";
  return "not configured — add SERPER_API_KEY";
}
