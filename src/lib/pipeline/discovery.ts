import { CampaignStatus, LeadStatus } from "@/lib/enums";
import { scoreProspects } from "@/lib/ai";
import { env } from "@/lib/env";
import { getLeadSearchProvider } from "@/lib/leads/provider";
import { pickBestEmail, scrapeSite, type SiteProfile } from "@/lib/leads/scraper";
import { runVerificationForLeads } from "@/lib/verify/verify";
import { draftForLeads } from "@/lib/pipeline/outreach";
import { db } from "@/lib/db";
import type { Campaign } from "@prisma/client";
import { checkAndRollQuotaPeriod, parseJsonField, remainingLeadQuota } from "@/lib/workspace";
import { truncate } from "@/lib/utils";

export type DiscoverySummary = {
  provider: string;
  candidatesFound: number;
  blockedAggregators: number;
  duplicatesSkipped: number;
  noEmailDropped: number;
  scored: number;
  qualified: number;
  verified: number;
  drafted: number;
  quotaRemaining: number;
  notes: string[];
  queryStats: { query: string; raw: number }[];
};

const MAX_PER_RUN = 10;
const BATCH_SIZE = 8; // prospects per Gemini call (free-tier batching)

/** Stage 1 pipeline: search → scrape → batch-score → verify → auto-draft. */
export async function runDiscovery(
  workspaceId: string,
  campaignId?: string,
): Promise<DiscoverySummary> {
  const ws = await checkAndRollQuotaPeriod(workspaceId);
  const campaign = campaignId
    ? await db.campaign.findFirst({ where: { id: campaignId, workspaceId } })
    : await db.campaign.findFirst({
        where: { workspaceId, status: { in: [CampaignStatus.ACTIVE, CampaignStatus.DRAFT] } },
        orderBy: { createdAt: "desc" },
      });
  if (!campaign) throw new Error("No campaign found — complete onboarding first.");
  if (campaign.status === CampaignStatus.PAUSED) throw new Error("Campaign is paused.");

  const notes: string[] = [];
  const provider = getLeadSearchProvider();
  const queries = parseJsonField<string[]>(campaign.searchQueries, []).slice(0, 3); // Serper budget: max 3 credits per scan
  const quotaRemaining = remainingLeadQuota(ws);
  const budget = Math.min(MAX_PER_RUN, quotaRemaining);

  if (budget <= 0) {
    return {
      provider: provider.name,
      candidatesFound: 0,
      blockedAggregators: 0,
      duplicatesSkipped: 0,
      noEmailDropped: 0,
      scored: 0,
      qualified: 0,
      verified: 0,
      drafted: 0,
      quotaRemaining: 0,
      notes: [`Monthly lead quota reached (${ws.leadsUsedThisMonth}/${ws.monthlyLeadQuota}). The quota resets automatically at the start of each month.`],
      queryStats: [],
    };
  }

  // 1. Search
  const fallbackQuery = `${campaign.niche ?? ""} ${campaign.location ?? ""}`.trim();
  const effectiveQueries = queries.length ? queries : fallbackQuery ? [fallbackQuery] : [];
  if (effectiveQueries.length === 0) {
    return {
      provider: provider.name,
      candidatesFound: 0,
      blockedAggregators: 0,
      duplicatesSkipped: 0,
      noEmailDropped: 0,
      scored: 0,
      qualified: 0,
      verified: 0,
      drafted: 0,
      quotaRemaining,
      notes: ["This campaign has no search queries and no niche/location to fall back on — add search queries in Campaigns → Edit."],
      queryStats: [],
    };
  }
  const search = await provider.search({
    queries: effectiveQueries,
    location: campaign.location ?? "",
    niche: campaign.niche ?? "",
    limit: budget,
  });
  const candidates = search.candidates;
  const queryErrors = search.queryStats.filter((q) => q.error);
  if (queryErrors.length > 0) {
    notes.push(
      `Search provider error on ${queryErrors.length}/${search.queryStats.length} quer${search.queryStats.length === 1 ? "y" : "ies"}: ${queryErrors[0].error}`,
    );
  }
  if (search.blockedAggregators > 0) {
    notes.push(
      `${search.blockedAggregators} job-board/directory result${search.blockedAggregators === 1 ? "" : "s"} filtered out automatically.`,
    );
  }
  if (candidates.length === 0 && search.rawResults > 0) {
    notes.push(
      "Google returned only job boards and directories for these queries — edit the campaign's search queries to target business websites directly (Campaigns → Edit).",
    );
  }

  // 2. Deduplicate by domain/email per workspace + suppression list
  const [existing, suppressed] = await Promise.all([
    db.lead.findMany({
      where: { workspaceId },
      select: { domain: true, email: true },
    }),
    db.suppressionEntry.findMany({ select: { email: true, domain: true } }),
  ]);
  const existingDomains = new Set(existing.map((l) => l.domain).filter(Boolean) as string[]);
  const existingEmails = new Set(existing.map((l) => l.email).filter(Boolean) as string[]);
  const suppressedEmails = new Set(suppressed.map((s) => s.email));
  const suppressedDomains = new Set(suppressed.map((s) => s.domain).filter(Boolean) as string[]);

  const fresh = candidates.filter((c) => {
    if (existingDomains.has(c.domain)) return false;
    if (c.email && existingEmails.has(c.email)) return false;
    if (c.email && suppressedEmails.has(c.email)) return false;
    if (suppressedDomains.has(c.domain)) return false;
    return true;
  });
  const duplicatesSkipped = candidates.length - fresh.length;
  const toProcess = fresh.slice(0, budget);

  if (toProcess.length === 0) {
    await db.campaign.update({ where: { id: campaign.id }, data: { lastDiscoveryAt: new Date() } });
    return {
      provider: provider.name,
      candidatesFound: candidates.length,
      blockedAggregators: search.blockedAggregators,
      duplicatesSkipped,
      noEmailDropped: 0,
      scored: 0,
      qualified: 0,
      verified: 0,
      drafted: 0,
      quotaRemaining,
      queryStats: search.queryStats,
      notes: duplicatesSkipped > 0 ? [`${duplicatesSkipped} duplicates/suppressed skipped — all results already known.`] : ["No new candidates found this run."],
    };
  }

  // 3. Scrape candidates in waves and STOP as soon as enough prospects WITH
  // a real email are collected — email is the hard gate (no email, no lead),
  // so we keep pulling from the search pool until the batch is full of
  // contactable prospects instead of scraping a fixed 10 and hoping.
  const SCRAPE_WAVE = 8; // parallel fetches per wave
  const SCRAPE_MAX = 24; // absolute ceiling on site fetches per run
  const profileByDomain = new Map<string, SiteProfile | null>();
  let noEmailDropped = 0;
  const withEmail: { candidate: (typeof fresh)[number]; email: string }[] = [];

  const scrapePool = fresh.slice(0, Math.max(SCRAPE_MAX, budget));
  for (let start = 0; start < scrapePool.length && withEmail.length < budget; start += SCRAPE_WAVE) {
    const wave = scrapePool.slice(start, start + SCRAPE_WAVE);
    const results = await Promise.all(
      wave.map(async (c) => ({
        c,
        profile: await scrapeSite(c.sourceUrl).catch(() => null),
      })),
    );
    for (const { c, profile } of results) {
      profileByDomain.set(c.domain, profile);
      const email =
        c.email ?? (profile?.emails.length ? pickBestEmail(profile.emails) : null);
      if (!email) {
        noEmailDropped++;
        continue;
      }
      withEmail.push({ candidate: c, email });
    }
  }
  if (noEmailDropped > 0) {
    notes.push(
      `${noEmailDropped} prospect${noEmailDropped === 1 ? "" : "s"} dropped — no email address found.`,
    );
  }

  // 4. Batch-score prospects against the ICP (5–10 per Gemini call)
  const icpSummary = buildIcpSummary(campaign);
  const scored: {
    candidate: (typeof toProcess)[number];
    email: string;
    signal: string;
    fitScore: number;
    reason: string;
  }[] = [];

  for (let i = 0; i < withEmail.length; i += BATCH_SIZE) {
    const batch = withEmail.slice(i, i + BATCH_SIZE);
    const results = await scoreProspects({
      icpSummary,
      threshold: env.qualifyThreshold,
      workspaceId,
      prospects: batch.map((item) => ({
        id: item.candidate.domain,
        companyName: item.candidate.companyName,
        domain: item.candidate.domain,
        snippet: item.candidate.snippet,
        signalEvidence: item.candidate.signalEvidence,
      })),
    });
    const byId = new Map(results.map((r) => [r.id, r]));
    for (const item of batch) {
      const c = item.candidate;
      const r = byId.get(c.domain);
      if (!r) continue;
      if (r.qualified && r.fitScore >= env.qualifyThreshold) {
        scored.push({
          candidate: c,
          email: item.email,
          signal: truncate(r.buyingSignal || c.signalEvidence || "No clear buying signal observed", 200),
          fitScore: r.fitScore,
          reason: r.reason,
        });
      }
    }
  }

  // 5. Save qualified leads
  const createdIds: string[] = [];
  for (const item of scored) {
    const profile = profileByDomain.get(item.candidate.domain) ?? null;
    try {
      const lead = await db.lead.create({
        data: {
          workspaceId,
          campaignId: campaign.id,
          companyName: item.candidate.companyName,
          domain: item.candidate.domain,
          email: item.email,
          sourceUrl: item.candidate.sourceUrl,
          buyingSignal: item.signal,
          fitScore: item.fitScore,
          status: LeadStatus.QUALIFIED,
          rawContext: JSON.stringify({
            snippet: item.candidate.snippet,
            scoreReason: item.reason,
            scraped: profile
              ? {
                  ok: profile.ok,
                  title: profile.title,
                  description: profile.description,
                  headings: profile.headings.slice(0, 8),
                  socialLinks: profile.socialLinks,
                  triggerEvidence: profile.triggerEvidence,
                  emailsFound: profile.emails,
                }
              : { ok: false, error: "scrape unavailable" },
            discoveredAt: new Date().toISOString(),
          }),
        },
      });
      createdIds.push(lead.id);
    } catch {
      notes.push(`Skipped duplicate ${item.candidate.domain}`);
    }
  }

  // 6. Verification gate (Stage 2)
  const verification = createdIds.length
    ? await runVerificationForLeads(workspaceId, createdIds)
    : { verified: 0, risky: 0, invalid: 0, suppressed: 0 };

  // 7. Auto-draft emails for sendable leads (Stage 3 prep) — VALID plus
  // RISKY role-based addresses (the send gate accepts both).
  const draftable = await db.lead.findMany({
    where: {
      id: { in: createdIds },
      workspaceId,
      verificationStatus: { in: ["VALID", "RISKY"] },
    },
    take: 5,
  });
  let drafted = 0;
  if (draftable.length > 0) {
    const res = await draftForLeads(workspaceId, campaign.id, draftable.map((l) => l.id));
    drafted = res.length;
  }

  await db.campaign.update({ where: { id: campaign.id }, data: { lastDiscoveryAt: new Date() } });
  await db.workspace.update({
    where: { id: workspaceId },
    data: { leadsUsedThisMonth: ws.leadsUsedThisMonth + createdIds.length },
  });

  return {
    provider: provider.name,
    candidatesFound: candidates.length,
    blockedAggregators: search.blockedAggregators,
    duplicatesSkipped,
    noEmailDropped,
    scored: withEmail.length,
    qualified: createdIds.length,
    verified: verification.verified + verification.risky,
    drafted,
    quotaRemaining: Math.max(0, quotaRemaining - createdIds.length),
    queryStats: search.queryStats,
    notes: notes.slice(0, 5),
  };
}

export function buildIcpSummary(campaign: Campaign): string {
  const icp = parseJsonField<{
    industries?: string[];
    companySize?: string;
    geographies?: string[];
    painPoints?: string[];
    buyingSignals?: string[];
  }>(campaign.icp, {});
  return [
    `Business: ${campaign.businessName}`,
    `Offer: ${campaign.offerSummary}`,
    campaign.valueProposition ? `Value proposition: ${campaign.valueProposition}` : "",
    `Target location: ${campaign.location ?? "any"}`,
    `Niche: ${campaign.niche ?? "any"}`,
    icp.industries?.length ? `ICP industries: ${icp.industries.join(", ")}` : "",
    icp.companySize ? `ICP size: ${icp.companySize}` : "",
    icp.buyingSignals?.length ? `Buying signals to look for: ${icp.buyingSignals.join("; ")}` : "",
    icp.painPoints?.length ? `Pain points we solve: ${icp.painPoints.join("; ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
