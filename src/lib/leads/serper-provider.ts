import { env } from "@/lib/env";
import type { LeadCandidate, LeadSearchProvider, SearchRequest } from "@/lib/leads/types";
import { domainFromUrl, truncate } from "@/lib/utils";

type SerperOrganicResult = {
  title?: string;
  link?: string;
  snippet?: string;
};

const SIGNAL_PATTERNS: RegExp[] = [
  /\bhiring\b/i, /\bnow hiring\b/i, /\bwe're hiring\b/i,
  /\bnew location\b/i, /\bgrand opening\b/i, /\bnow open\b/i,
  /\bno website\b/i, /\bfacebook page\b/i, /\boutdated\b/i,
  /\bbad reviews\b/i, /\bpoor (customer service|reviews)\b/i,
  /\bunder construction\b/i, /\bcoming soon\b/i,
];

function detectSignal(text: string): string | undefined {
  for (const pattern of SIGNAL_PATTERNS) {
    const m = text.match(pattern);
    if (m) return `Search snippet suggests: "${m[0]}" — ${truncate(text, 160)}`;
  }
  return undefined;
}

/**
 * Optional Serper.dev adapter (free tier available). Enable by setting
 * SERPER_API_KEY (LEAD_SEARCH_PROVIDER="auto" picks it up automatically).
 */
export class SerperLeadSearchProvider implements LeadSearchProvider {
  readonly name = "serper";

  async search(req: SearchRequest): Promise<LeadCandidate[]> {
    if (!env.serperApiKey) {
      throw new Error("SERPER_API_KEY is not configured — falling back to another provider.");
    }

    const candidates = new Map<string, LeadCandidate>();
    const queries = req.queries.slice(0, 3); // hard credit budget: 3 searches per scan

    for (const query of queries) {
      let results: SerperOrganicResult[] = [];
      try {
        const res = await fetch("https://google.serper.dev/search", {
          method: "POST",
          headers: {
            "X-API-KEY": env.serperApiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ q: query, num: 10 }),
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          console.warn(`[serper] query failed (${res.status}): ${query}`);
          continue;
        }
        const json = (await res.json()) as { organic?: SerperOrganicResult[] };
        results = json.organic ?? [];
      } catch (err) {
        console.warn(`[serper] query error for "${query}":`, err);
        continue;
      }

      for (const r of results) {
        if (!r.link) continue;
        const domain = domainFromUrl(r.link);
        if (!domain.includes(".") || candidates.has(domain)) continue;
        const text = `${r.title ?? ""} — ${r.snippet ?? ""}`;
        candidates.set(domain, {
          companyName: (r.title ?? domain)
            .replace(/\s*[-|·].*$/, "")
            .trim()
            .slice(0, 80) || domain,
          domain,
          sourceUrl: r.link,
          snippet: truncate(r.snippet ?? r.title ?? "", 280),
          signalEvidence: detectSignal(text),
        });
      }
      if (candidates.size >= req.limit) break;
    }

    return Array.from(candidates.values()).slice(0, req.limit);
  }
}
