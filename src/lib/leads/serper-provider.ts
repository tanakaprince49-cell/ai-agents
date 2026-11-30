import { env } from "@/lib/env";
import type { LeadCandidate, LeadSearchProvider, SearchRequest, SearchResponse } from "@/lib/leads/types";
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

/**
 * Aggregators, job boards, directories, and social platforms — these show up
 * for every "hiring"/"buying signal" query but are NEVER the prospect. The
 * real business is behind the listing. Scraping them yields the platform's
 * own support@ address, which is how junk leads like "Co — support@zippia.com"
 * used to enter the queue.
 */
const AGGREGATOR_DOMAINS = new Set([
  // job boards & recruiting platforms
  "indeed.com", "linkedin.com", "glassdoor.com", "ziprecruiter.com", "zippia.com",
  "monster.com", "simplyhired.com", "careerbuilder.com", "craigslist.org",
  "wellfound.com", "angel.co", "workable.com", "lever.co", "greenhouse.io",
  "ashbyhq.com", "smartrecruiters.com", "bamboohr.com", "jobvite.com",
  "dice.com", "upwork.com", "fiverr.com", "jackandjill.ai", "join.com",
  // directories & review sites
  "yelp.com", "yellowpages.com", "tripadvisor.com", "bbb.org", "manta.com",
  "crunchbase.com", "clutch.co", "g2.com", "capterra.com", "trustpilot.com",
  // social & content platforms
  "facebook.com", "instagram.com", "twitter.com", "x.com", "youtube.com",
  "tiktok.com", "reddit.com", "quora.com", "medium.com", "pinterest.com",
  // generic knowledge / commerce
  "wikipedia.org", "amazon.com", "ebay.com", "github.com", "forbes.com",
  "businessinsider.com", "bloomberg.com", "techcrunch.com",
]);

function isAggregator(domain: string): boolean {
  const d = domain.toLowerCase();
  if (AGGREGATOR_DOMAINS.has(d)) return true;
  // subdomains of blocked platforms (e.g. jobs.lever.co, uk.indeed.com)
  for (const blocked of AGGREGATOR_DOMAINS) {
    if (d.endsWith(`.${blocked}`)) return true;
  }
  return /^(jobs|careers|careers\.|boards)\./.test(d);
}

/**
 * Negative site operators appended to every query: Google excludes these
 * job boards SERVER-SIDE, so the 30 result slots per query come back filled
 * with real business websites instead of 90 listings we would just discard.
 * Without this, a "hiring"-signal query returns ~95% job boards.
 */
const EXCLUDE_OPERATORS = [
  "indeed.com",
  "linkedin.com",
  "glassdoor.com",
  "ziprecruiter.com",
  "zippia.com",
  "simplyhired.com",
  "monster.com",
  "wellfound.com",
  "workable.com",
  "lever.co",
  "greenhouse.io",
  "craigslist.org",
]
  .map((d) => `-site:${d}`)
  .join(" ");

/**
 * Repair AI-generated queries that TARGET platforms we exclude
 * (e.g. "… site:linkedin.com"): a positive site: operator combined with our
 * -site: exclusion is a logical contradiction that returns ZERO results, and
 * LinkedIn/Twitter posts never yield contactable business emails anyway.
 * Strip those clauses and keep the meaningful keywords.
 */
function sanitizeQuery(raw: string): string {
  const cleaned = raw
    .replace(/site:([a-z0-9.-]+)/gi, (m, dom: string) =>
      isAggregator(dom.toLowerCase()) ? " " : m,
    )
    .replace(/\s+/g, " ")
    .trim();
  return cleaned;
}

/** Extract a human company name from a SERP title. The old regex cut at ANY
 *  hyphen — "Technical Co-Founder – X" became "Technical Co". Only strip on
 *  SPACED separators (" | ", " – ", " - "), else prettify the domain. */
function companyNameFromTitle(title: string | undefined, domain: string): string {
  const cleaned = (title ?? "")
    .split(/\s+[|–—·•]\s+|\s+-\s+/)[0]
    .trim();
  if (cleaned.length >= 3 && !/^(home|welcome|jobs|careers)\b/i.test(cleaned)) {
    return cleaned.slice(0, 80);
  }
  // fallback: prettified domain ("acme-plumbing.com" -> "Acme Plumbing")
  const base = domain.replace(/\.[a-z.]+$/i, "").replace(/[-_]+/g, " ").trim();
  return base
    ? base.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 80)
    : domain;
}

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

  async search(req: SearchRequest): Promise<SearchResponse> {
    if (!env.serperApiKey) {
      throw new Error("SERPER_API_KEY is not configured — falling back to another provider.");
    }

    const candidates = new Map<string, LeadCandidate>();
    const queries = req.queries.slice(0, 3); // hard credit budget: 3 searches per scan
    let blockedAggregators = 0;
    let rawResults = 0;
    const queryStats: { query: string; raw: number; error?: string }[] = [];

    for (const rawQuery of queries) {
      const sanitized = sanitizeQuery(rawQuery);
      if (!sanitized) {
        queryStats.push({
          query: rawQuery,
          raw: 0,
          error: "query only targeted blocked platforms (e.g. site:linkedin.com) — edit it in Campaigns",
        });
        continue;
      }
      const query = sanitized.includes("-site:")
        ? sanitized // user already added exclusions — respect them as-is
        : `${sanitized} ${EXCLUDE_OPERATORS}`;
      let results: SerperOrganicResult[] = [];
      try {
        const res = await fetch("https://google.serper.dev/search", {
          method: "POST",
          headers: {
            "X-API-KEY": env.serperApiKey,
            "Content-Type": "application/json",
          },
          // 1 credit per query at num:10 (11+ results costs 2 credits — with
          // job boards pre-excluded by the query operators, the top 10 are
          // real businesses anyway).
          body: JSON.stringify({ q: query, num: 10 }),
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          const body = await res.text().catch(() => "");
          console.warn(`[serper] query failed (${res.status}): ${query} — ${body.slice(0, 200)}`);
          queryStats.push({
            query: rawQuery,
            raw: 0,
            error: `HTTP ${res.status}${res.status === 403 ? " — Serper rejected the key (out of credits or invalid key)" : res.status === 429 ? " — rate limited" : ""}${body ? `: ${body.slice(0, 120)}` : ""}`,
          });
          continue;
        }
        const json = (await res.json()) as { organic?: SerperOrganicResult[] };
        results = json.organic ?? [];
        rawResults += results.length;
        queryStats.push({ query: rawQuery, raw: results.length });
      } catch (err) {
        console.warn(`[serper] query error for "${query}":`, err);
        queryStats.push({
          query: rawQuery,
          raw: 0,
          error: err instanceof Error ? err.message.slice(0, 120) : String(err).slice(0, 120),
        });
        continue;
      }

      for (const r of results) {
        if (!r.link) continue;
        const domain = domainFromUrl(r.link);
        if (!domain.includes(".") || candidates.has(domain)) continue;
        if (isAggregator(domain)) {
          blockedAggregators++; // backstop — query operators should pre-filter
          continue;
        }
        const text = `${r.title ?? ""} — ${r.snippet ?? ""}`;
        candidates.set(domain, {
          companyName: companyNameFromTitle(r.title, domain),
          domain,
          sourceUrl: r.link,
          snippet: truncate(r.snippet ?? r.title ?? "", 280),
          signalEvidence: detectSignal(text),
        });
      }
      if (candidates.size >= req.limit) break;
    }

    return {
      candidates: Array.from(candidates.values()).slice(0, req.limit),
      blockedAggregators,
      rawResults,
      queryStats,
    };
  }
}
