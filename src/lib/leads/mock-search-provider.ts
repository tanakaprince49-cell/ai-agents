import type { LeadCandidate, LeadSearchProvider, SearchRequest } from "@/lib/leads/types";
import { hashSeed, titleCase, truncate } from "@/lib/utils";

const AREA_PREFIXES = [
  "Sunset Valley", "Barton Springs", "Zilker", "Eastgate", "Hill Country",
  "Riverside", "Mueller", "North Loop", "Terrace", "Lone Star",
  "Chicon Street", "Shoal Creek", "Wheatsville", "Pecan Grove",
];

const SIGNAL_TEMPLATES = [
  "Google listing shows 3.2 stars with recent complaints about missed calls",
  "Announced a second location last month and is hiring two front-desk staff",
  "Website template last updated years ago; no online booking",
  "Relies on a Facebook page only — no website found",
  "Posted a hiring ad for an office manager on a local job board",
  "Owner publicly mentioned phone overload after a staff resignation",
  "Reviews mention slow appointment scheduling and voicemail backlogs",
  "New equipment launch announced; no email newsletter on the site",
  "Extended hours announced; booking is phone-only",
  "Asked for marketing advice in a local business Facebook group",
  "Website SSL certificate recently expired",
  "Competitor in the same area closed down, likely patient/customer influx",
  "Hours on Google Business profile are outdated, frustrating customers",
  "Running paid ads but landing page is a bare placeholder",
];

const TLDS = [".com", ".co", ".net"];

function slug(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/**
 * Zero-cost default provider: generates realistic, deterministic sample
 * prospects with varied "email health" so every stage of the pipeline
 * (scoring, verification gate, drafting, sending) can be demonstrated.
 */
export class MockLeadSearchProvider implements LeadSearchProvider {
  readonly name = "mock";

  async search(req: SearchRequest): Promise<LeadCandidate[]> {
    const { location, niche, limit } = req;
    const typeLabel = niche
      ? titleCase(niche).replace(/s$/i, "")
      : "Services";
    const loc = location || "Downtown";

    // Rotate the catalog between runs so repeated "Run Discovery" feels alive.
    const offset = Math.floor(Date.now() / 600_000) % AREA_PREFIXES.length;
    const out: LeadCandidate[] = [];

    for (let i = 0; i < Math.min(limit, AREA_PREFIXES.length); i++) {
      const idx = (i + offset) % AREA_PREFIXES.length;
      const prefix = AREA_PREFIXES[idx];
      const companyName = `${prefix} ${typeLabel}`;
      const domainBase = slug(`${prefix}-${typeLabel}`).slice(0, 28);
      const domain = `${domainBase}${TLDS[idx % TLDS.length]}`;
      const signal = SIGNAL_TEMPLATES[idx % SIGNAL_TEMPLATES.length];
      const seed = hashSeed(companyName + domain);

      // Varied email health: role-based, disposable, broken syntax, missing.
      let email: string | null = `${slug(prefix)}@${domain}`;
      if (idx === 6) email = `info@${domain}`; // role-based
      if (idx === 9) email = `${slug(prefix)}@mailinator.com`; // disposable
      if (idx === 10) email = `${slug(prefix)}@`; // broken syntax
      if (idx === 12) email = null; // no email discovered
      if (seed % 11 === 0) email = `hello@${domain}`;

      out.push({
        companyName,
        domain,
        sourceUrl: `https://${domain}`,
        snippet: truncate(
          `${companyName} in ${loc} — ${typeLabel.toLowerCase()} serving local customers. Website and public listings mention: ${signal}.`,
          280,
        ),
        signalEvidence: signal,
        email,
      });
    }
    return out;
  }
}
