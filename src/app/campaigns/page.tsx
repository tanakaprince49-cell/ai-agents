import type { Metadata } from "next";
import AppShell from "@/components/app-shell";
import { PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { ensureDefaultWorkspace, parseJsonField } from "@/lib/workspace";
import { CampaignsClient, type CampaignView } from "@/components/campaigns-client";

export const metadata: Metadata = {
  title: "Campaigns",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  const ws = await ensureDefaultWorkspace();

  const [campaigns, leadCounts] = await Promise.all([
    db.campaign.findMany({
      where: { workspaceId: ws.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    db.lead.groupBy({
      by: ["campaignId"],
      where: { workspaceId: ws.id },
      _count: { _all: true },
    }),
  ]);

  const countByCampaign = new Map(
    leadCounts.map((r) => [r.campaignId ?? "", r._count._all]),
  );

  const views: CampaignView[] = campaigns.map((c) => ({
    id: c.id,
    businessName: c.businessName,
    websiteUrl: c.websiteUrl,
    location: c.location,
    niche: c.niche,
    offerSummary: c.offerSummary,
    valueProposition: c.valueProposition,
    senderName: c.senderName,
    senderCompany: c.senderCompany,
    approvalMode: c.approvalMode,
    status: c.status,
    searchQueries: parseJsonField<string[]>(c.searchQueries, []),
    icp: parseJsonField<{
      industries?: string[];
      geographies?: string[];
      buyingSignals?: string[];
      painPoints?: string[];
      companySize?: string;
    }>(c.icp, {}),
    leadCount: countByCampaign.get(c.id) ?? 0,
    lastDiscoveryAt: c.lastDiscoveryAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
  }));

  return (
    <AppShell active="campaigns">
      <PageHeader
        title="Campaigns"
        description="Each campaign is its own AI sales agent — its own offer, target market, search strategy, and sending mode. Run several side by side and manage each one here."
      />
      <CampaignsClient campaigns={views} />
    </AppShell>
  );
}
