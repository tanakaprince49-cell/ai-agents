import Link from "next/link";
import AppShell from "@/components/app-shell";
import { Badge, PageHeader } from "@/components/ui";
import { getLeadsPageData } from "@/lib/queries";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { env } from "@/lib/env";
import { leadSearchProviderName } from "@/lib/leads/provider";
import { LeadsClient } from "@/components/leads-client";

export const dynamic = "force-dynamic";

const FILTERS: { key: string; label: string }[] = [
  { key: "all", label: "Active pipeline" },
  { key: "VERIFIED", label: "Verified" },
  { key: "QUEUED", label: "Queued" },
  { key: "CONTACTED", label: "Contacted" },
  { key: "HOT", label: "Hot" },
  { key: "SUPPRESSED", label: "Suppressed" },
  { key: "DISCARDED", label: "Discarded" },
];

export default async function LeadsPage({
  searchParams,
}: {
  searchParams?: { status?: string };
}) {
  const ws = await ensureDefaultWorkspace();
  const status = searchParams?.status ?? "all";
  const data = await getLeadsPageData(ws.id, status);

  return (
    <AppShell active="leads">
      <PageHeader
        title="Leads & Approval Queue"
        description="Discovered prospects, their buying signals, verification status, and AI-drafted emails awaiting your approval."
        actions={
          data.campaign ? (
            <Badge tone={data.campaign.approvalMode === "APPROVAL" ? "amber" : "emerald"}>
              {data.campaign.approvalMode === "APPROVAL" ? "Approval mode" : "Autopilot"}
            </Badge>
          ) : null
        }
      />

      {!data.campaign ? (
        <div className="card mb-4 flex items-center justify-between px-4 py-3">
          <p className="text-sm text-slate-400">No campaign yet — run onboarding first.</p>
          <Link href="/onboarding" className="btn-primary text-xs">
            Start onboarding →
          </Link>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === "all" ? "/leads" : `/leads?status=${f.key}`}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              status === f.key
                ? "border-indigo-700 bg-indigo-500/15 text-indigo-300"
                : "border-slate-800 text-slate-400 hover:bg-slate-900"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <LeadsClient leads={data.leads} demoMode={env.demoMode} provider={leadSearchProviderName()} />
    </AppShell>
  );
}
