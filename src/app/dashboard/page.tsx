import Link from "next/link";
import AppShell from "@/components/app-shell";
import { Badge, EmptyState, Meter, PageHeader, StatCard } from "@/components/ui";
import { getDashboardStats } from "@/lib/queries";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { env } from "@/lib/env";
import { leadSearchProviderName } from "@/lib/leads/provider";
import { timeAgo } from "@/lib/utils";
import { IconBolt, IconFire, IconMail, IconRefresh } from "@/components/icons";
import { ProcessQueueButton, SimulateReplyButton } from "@/components/demo-actions";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const ws = await ensureDefaultWorkspace();
  const stats = await getDashboardStats(ws.id);

  const bounceTone = stats.bounceRate > env.maxBounceRatePercent ? "rose" : stats.bounceRate > 1 ? "amber" : "emerald";
  const quotaTone =
    stats.workspace.leadsUsedThisMonth / stats.workspace.monthlyLeadQuota > 0.8 ? "amber" : "indigo";

  return (
    <AppShell active="dashboard">
      <PageHeader
        title={`Welcome back, ${stats.workspace.name}`}
        description="Overview, usage and deliverability health — everything the pipeline is doing right now."
        actions={
          <>
            {env.demoMode ? <SimulateReplyButton /> : null}
            <ProcessQueueButton />
          </>
        }
      />

      {stats.hotAlertsOpen > 0 ? (
        <Link
          href="/alerts"
          className="mb-6 flex items-center justify-between rounded-xl border border-rose-800/60 bg-rose-950/50 px-4 py-3 transition-colors hover:bg-rose-900/40"
        >
          <div className="flex items-center gap-3">
            <IconFire className="h-5 w-5 text-rose-400" />
            <div>
              <p className="text-sm font-semibold text-rose-200">
                🔥 {stats.hotAlertsOpen} hot lead{stats.hotAlertsOpen > 1 ? "s" : ""} waiting for you
              </p>
              <p className="text-xs text-rose-400/80">Prospects replied with interest — speed-to-lead matters, respond within 15 minutes.</p>
            </div>
          </div>
          <span className="text-xs font-medium text-rose-300">Open alerts →</span>
        </Link>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Leads found"
          value={stats.leads.total}
          sub={`${stats.leads.byStatus["VERIFIED"] ?? 0} verified · ${stats.leads.byStatus["QUALIFIED"] ?? 0} scored`}
          icon={<IconRefresh className="h-4 w-4" />}
        />
        <StatCard
          label="Emails today"
          value={`${stats.emailsSentToday}${stats.dailyCap > 0 ? ` / ${stats.dailyCap}` : ""}`}
          sub="vs. safe daily cap across mailboxes"
          tone="indigo"
          icon={<IconMail className="h-4 w-4" />}
        />
        <StatCard
          label="Bounce rate"
          value={`${stats.bounceRate.toFixed(1)}%`}
          sub={`auto-pause above ${env.maxBounceRatePercent}%`}
          tone={bounceTone}
        />
        <StatCard
          label="Hot alerts"
          value={stats.hotAlertsOpen}
          sub={stats.hotAlertsOpen > 0 ? "respond within 15 min" : "no open alerts"}
          tone={stats.hotAlertsOpen > 0 ? "rose" : "slate"}
          icon={<IconFire className="h-4 w-4" />}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-200">Pipeline</h2>
            <Badge tone={stats.campaign?.status === "ACTIVE" ? "emerald" : "slate"}>
              {stats.campaign?.status ?? "no campaign"}
            </Badge>
          </div>
          {stats.campaign ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-200">{stats.campaign.businessName}</p>
                  <p className="text-xs text-slate-500">
                    {stats.campaign.approvalMode === "APPROVAL" ? "Approval mode — you click send" : "Autopilot — sends within safety rules"} ·
                    discovery via <span className="text-slate-400">{leadSearchProviderName()}</span>
                    {stats.campaign.lastDiscoveryAt ? ` · last run ${timeAgo(stats.campaign.lastDiscoveryAt)}` : " · never run"}
                  </p>
                </div>
                <Link href="/leads" className="btn-secondary text-xs">
                  Open lead queue →
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Verified", stats.leads.byStatus["VERIFIED"] ?? 0, "text-emerald-300"],
                  ["Queued", stats.leads.byStatus["QUEUED"] ?? 0, "text-sky-300"],
                  ["Contacted", stats.leads.byStatus["CONTACTED"] ?? 0, "text-indigo-300"],
                  ["Hot", stats.leads.byStatus["HOT"] ?? 0, "text-rose-300"],
                ].map(([label, value, tone]) => (
                  <div key={label as string} className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2.5">
                    <p className={`text-lg font-semibold ${tone}`}>{value as number}</p>
                    <p className="text-[11px] text-slate-500">{label as string}</p>
                  </div>
                ))}
              </div>
              <div className="pt-1">
                <Meter
                  value={stats.workspace.leadsUsedThisMonth}
                  max={stats.workspace.monthlyLeadQuota}
                  tone={quotaTone}
                  label={`Monthly lead quota (${stats.workspace.planTier})`}
                />
              </div>
            </div>
          ) : (
            <EmptyState
              title="No campaign yet"
              description="Run the onboarding wizard to let the AI extract your offer, ideal customer profile, and first search queries."
              action={
                <Link href="/onboarding" className="btn-primary">
                  Start onboarding →
                </Link>
              }
            />
          )}
        </div>

        <div className="card space-y-4 p-5">
          <h2 className="text-sm font-semibold text-slate-200">AI usage &amp; mailboxes</h2>
          <Meter
            value={stats.aiUsage.requestsToday}
            max={stats.aiUsage.rpdLimit}
            tone={stats.aiUsage.requestsToday / stats.aiUsage.rpdLimit > 0.8 ? "amber" : "indigo"}
            label="Gemini free-tier requests today"
          />
          <div className="space-y-2">
            {stats.mailboxes.length === 0 ? (
              <p className="text-xs text-slate-500">No mailboxes — add one in Settings.</p>
            ) : (
              stats.mailboxes.map((m) => (
                <div key={m.id} className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-slate-300">{m.label}</p>
                    <Badge tone={m.status === "ACTIVE" ? "emerald" : "amber"}>{m.status}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">{m.email}</p>
                  <div className="mt-2">
                    <Meter value={m.sentToday} max={m.dailyLimit} tone={m.sentToday / m.dailyLimit > 0.8 ? "amber" : "indigo"} />
                  </div>
                  <p className="mt-1 text-[10px] text-slate-600">
                    {m.sentToday}/{m.dailyLimit} today · {m.sentTotal} lifetime · {m.bounceCount} bounces
                  </p>
                </div>
              ))
            )}
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2.5 text-[11px] text-slate-500">
            <IconBolt className="h-3.5 w-3.5 text-indigo-400" />
            {stats.aiUsage.requestsLastMinute}/{stats.aiUsage.rpmLimit} requests in the last minute (RPM limiter)
          </div>
        </div>
      </div>
    </AppShell>
  );
}
