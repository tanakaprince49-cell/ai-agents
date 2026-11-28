import Link from "next/link";
import { ArrowRight, Bell, Mail, ShieldCheck, Users } from "lucide-react";
import AppShell from "@/components/app-shell";
import { Badge, EmptyState, Meter, PageHeader, StatCard } from "@/components/ui";
import { AnimatedNumber, GlassCardMotion, GlassFadeIn } from "@/components/motion-primitives";
import { getDashboardStats } from "@/lib/queries";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { env } from "@/lib/env";
import { leadSearchProviderName } from "@/lib/leads/provider";
import { timeAgo } from "@/lib/utils";
import { ProcessQueueButton } from "@/components/queue-actions";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const ws = await ensureDefaultWorkspace();
  const stats = await getDashboardStats(ws.id);

  const bounceTone =
    stats.bounceRate > env.maxBounceRatePercent
      ? "rose"
      : stats.bounceRate > 1
        ? "amber"
        : "emerald";
  const quotaTone =
    stats.workspace.leadsUsedThisMonth / stats.workspace.monthlyLeadQuota > 0.8
      ? "amber"
      : "indigo";

  return (
    <AppShell active="dashboard">
      <PageHeader
        title="Command Center"
        description="Track buyer discovery, verified outreach volume, and live prospect conversations across your campaigns."
        actions={<ProcessQueueButton />}
      />

      {stats.hotAlertsOpen > 0 ? (
        <GlassFadeIn className="mb-6">
          <Link
            href="/alerts"
            className="card flex flex-wrap items-center justify-between gap-4 border-blue-200 bg-gradient-to-r from-blue-50/90 to-white/85 px-5 py-4 transition-all hover:shadow-glass-hover"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                <Bell className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display text-sm font-semibold text-slate-900">
                  {stats.hotAlertsOpen} interested buyer{stats.hotAlertsOpen > 1 ? "s" : ""} ready for
                  a response
                </p>
                <p className="text-xs text-slate-600">
                  Prospects replied with buying intent — follow up within 15 minutes to maximize
                  booked calls.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
              Review replies
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        </GlassFadeIn>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          delay={0.03}
          label="Qualified Prospects"
          value={<AnimatedNumber value={stats.leads.total} />}
          sub={`${stats.leads.byStatus["VERIFIED"] ?? 0} verified · ${stats.leads.byStatus["QUALIFIED"] ?? 0} scored`}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          delay={0.07}
          label="Outreach Sent Today"
          value={
            <>
              <AnimatedNumber value={stats.emailsSentToday} />
              {stats.dailyCap > 0 ? (
                <span className="text-base font-medium text-slate-400"> / {stats.dailyCap}</span>
              ) : null}
            </>
          }
          sub="Protected by daily mailbox caps"
          tone="indigo"
          icon={<Mail className="h-4 w-4" />}
        />
        <StatCard
          delay={0.11}
          label="Bounce Rate"
          value={<AnimatedNumber value={stats.bounceRate} decimals={1} suffix="%" />}
          sub={`Auto-pause threshold at ${env.maxBounceRatePercent}%`}
          tone={bounceTone}
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <StatCard
          delay={0.15}
          label="Interested Replies"
          value={<AnimatedNumber value={stats.hotAlertsOpen} />}
          sub={
            stats.hotAlertsOpen > 0
              ? "Target reply window: 15 min"
              : "All buyer replies handled"
          }
          tone={stats.hotAlertsOpen > 0 ? "indigo" : "slate"}
          icon={<Bell className="h-4 w-4" />}
        />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <GlassCardMotion delay={0.18} hover={false} className="card p-6 lg:col-span-2">
          <div className="mb-5 flex items-center justify-between border-b border-blue-100/80 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Active Pipeline
              </h2>
              <p className="text-xs text-slate-500">
                Live campaign performance and monthly prospect capacity
              </p>
            </div>
            <Badge tone={stats.campaign?.status === "ACTIVE" ? "emerald" : "slate"}>
              {stats.campaign?.status ?? "No campaign"}
            </Badge>
          </div>

          {stats.campaign ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-base font-semibold text-slate-900">
                    {stats.campaign.businessName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {stats.campaign.approvalMode === "APPROVAL"
                      ? "Approval mode — review before sending"
                      : "Autopilot — sends within safety rules"}{" "}
                    · Discovery via {leadSearchProviderName()}
                    {stats.campaign.lastDiscoveryAt
                      ? ` · Last scan ${timeAgo(stats.campaign.lastDiscoveryAt)}`
                      : " · Ready for first scan"}
                  </p>
                </div>
                <Link href="/leads" className="btn-secondary text-xs">
                  Open Prospect Queue
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-4 border-y border-blue-100/80 py-4 sm:grid-cols-4">
                {[
                  ["Verified", stats.leads.byStatus["VERIFIED"] ?? 0, "text-emerald-700"],
                  ["Queued", stats.leads.byStatus["QUEUED"] ?? 0, "text-blue-600"],
                  ["Contacted", stats.leads.byStatus["CONTACTED"] ?? 0, "text-indigo-700"],
                  ["Interested", stats.leads.byStatus["HOT"] ?? 0, "text-blue-700"],
                ].map(([label, value, tone]) => (
                  <div key={label as string}>
                    <p
                      className={`font-display text-2xl font-bold tracking-tight tabular-nums ${tone}`}
                    >
                      {value as number}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{label as string}</p>
                  </div>
                ))}
              </div>

              <div>
                <Meter
                  value={stats.workspace.leadsUsedThisMonth}
                  max={stats.workspace.monthlyLeadQuota}
                  tone={quotaTone}
                  label={`Monthly prospect quota (${stats.workspace.planTier.replace("_", " ")})`}
                />
              </div>
            </div>
          ) : (
            <EmptyState
              title="Launch your first customer acquisition campaign"
              description="Enter your website URL and target market. gdeck builds your ideal buyer profile, uncovers live buying signals, and drafts personalized outreach."
              action={
                <Link href="/onboarding" className="btn-primary">
                  Start Campaign Setup
                  <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />
          )}
        </GlassCardMotion>

        <GlassCardMotion delay={0.22} hover={false} className="card flex flex-col justify-between p-6">
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Delivery &amp; Capacity
              </h2>
              <p className="text-xs text-slate-500">Sender health across connected accounts</p>
            </div>

            <Meter
              value={stats.aiUsage.requestsToday}
              max={stats.aiUsage.rpdLimit}
              tone={stats.aiUsage.requestsToday / stats.aiUsage.rpdLimit > 0.8 ? "amber" : "indigo"}
              label="Daily reasoning requests"
            />

            <div className="space-y-3 border-t border-blue-100/80 pt-4">
              {stats.mailboxes.length === 0 ? (
                <Link
                  href="/settings"
                  className="glass-tint flex items-center justify-between gap-2 rounded-xl px-4 py-3 text-xs font-medium text-blue-700 transition-colors hover:bg-white"
                >
                  Connect your Gmail to start sending outreach — one click in Settings
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </Link>
              ) : (
                stats.mailboxes.map((m) => (
                  <div key={m.id} className="glass-tint rounded-xl p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-slate-900">{m.label}</p>
                      <Badge tone={m.status === "ACTIVE" ? "emerald" : "amber"}>
                        {m.status}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">{m.email}</p>
                    <div className="mt-2.5">
                      <Meter
                        value={m.sentToday}
                        max={m.dailyLimit}
                        tone={m.sentToday / m.dailyLimit > 0.8 ? "amber" : "indigo"}
                      />
                    </div>
                    <p className="mt-1.5 font-mono text-[11px] tabular-nums text-slate-500">
                      {m.sentToday}/{m.dailyLimit} today · {m.sentTotal} sent · {m.bounceCount} bounces
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <p className="mt-4 border-t border-blue-100/80 pt-3 font-mono text-[11px] tabular-nums text-slate-500">
            Rate guard: {stats.aiUsage.requestsLastMinute}/{stats.aiUsage.rpmLimit} requests / min
          </p>
        </GlassCardMotion>
      </div>
    </AppShell>
  );
}
