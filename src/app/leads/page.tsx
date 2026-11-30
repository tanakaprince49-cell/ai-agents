import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AppShell from "@/components/app-shell";
import { Badge, PageHeader } from "@/components/ui";
import { getLeadsPageData } from "@/lib/queries";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { db } from "@/lib/db";
import { leadSearchProviderName } from "@/lib/leads/provider";
import { LeadsClient } from "@/components/leads-client";

export const metadata: Metadata = {
  title: "Prospect Queue",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const FILTERS: { key: string; label: string }[] = [
  { key: "all", label: "Active pipeline" },
  { key: "VERIFIED", label: "Verified" },
  { key: "QUEUED", label: "Queued" },
  { key: "CONTACTED", label: "Contacted" },
  { key: "HOT", label: "Interested" },
  { key: "SUPPRESSED", label: "Suppressed" },
  { key: "DISCARDED", label: "Archived" },
];

export default async function LeadsPage({
  searchParams,
}: {
  searchParams?: { status?: string; campaign?: string };
}) {
  const ws = await ensureDefaultWorkspace();
  const status = searchParams?.status ?? "all";
  const campaignId = searchParams?.campaign ?? "";
  const [data, mailboxCount] = await Promise.all([
    getLeadsPageData(ws.id, status, campaignId || undefined),
    db.mailbox.count({ where: { workspaceId: ws.id, status: "ACTIVE" } }),
  ]);

  // Helper: keep the campaign selection when switching status filters.
  const leadsHref = (statusKey: string, campKey: string) => {
    const params = new URLSearchParams();
    if (statusKey !== "all") params.set("status", statusKey);
    if (campKey) params.set("campaign", campKey);
    const qs = params.toString();
    return qs ? `/leads?${qs}` : "/leads";
  };

  return (
    <AppShell active="leads">
      <PageHeader
        title="Prospect & Approval Queue"
        description="Review verified buyers, inspect the exact signal that qualified them, and approve outreach before it sends."
        actions={
          data.campaign && (campaignId || data.campaigns.length <= 1) ? (
            <Badge tone={data.campaign.approvalMode === "APPROVAL" ? "amber" : "emerald"}>
              {data.campaign.approvalMode === "APPROVAL" ? "Approval mode" : "Autopilot active"}
            </Badge>
          ) : null
        }
      />

      {data.campaign && mailboxCount === 0 ? (
        <div className="card mb-5 flex flex-wrap items-center justify-between gap-3 border-blue-200 bg-blue-50/70 px-5 py-4">
          <p className="text-sm text-slate-700">
            <span className="font-semibold text-slate-900">One more step:</span> connect your
            Gmail and the AI agent starts sending the drafts it writes for you.
          </p>
          <Link href="/settings" className="btn-primary text-xs">
            Connect Gmail
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : null}

      {!data.campaign ? (
        <div className="card mb-5 flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <p className="text-sm text-slate-600">
            Launch your first campaign to start discovering high-intent buyers automatically.
          </p>
          <Link href="/onboarding" className="btn-primary text-xs">
            Start Campaign Setup
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : null}

      {data.campaigns.length > 1 ? (
        <div className="glass-tint mb-3 inline-flex flex-wrap gap-1 rounded-xl p-1">
          <Link
            href={leadsHref(status, "")}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
              !campaignId
                ? "bg-white text-blue-700 shadow-sm"
                : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
            }`}
          >
            All campaigns
          </Link>
          {data.campaigns.map((c) => (
            <Link
              key={c.id}
              href={leadsHref(status, c.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                campaignId === c.id
                  ? "bg-white text-blue-700 shadow-sm"
                  : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
              }`}
            >
              {c.businessName}
            </Link>
          ))}
        </div>
      ) : null}

      <div className="glass-tint mb-5 inline-flex flex-wrap gap-1 rounded-xl p-1">
        {FILTERS.map((f) => {
          const active = status === f.key;
          return (
            <Link
              key={f.key}
              href={leadsHref(f.key, campaignId)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                active
                  ? "bg-white text-blue-700 shadow-sm"
                  : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      <LeadsClient leads={data.leads} provider={leadSearchProviderName()} campaignId={campaignId || null} />
    </AppShell>
  );
}
