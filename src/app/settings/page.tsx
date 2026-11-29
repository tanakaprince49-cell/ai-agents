import AppShell from "@/components/app-shell";
import { Badge, Meter, PageHeader } from "@/components/ui";
import { getSettingsPageData } from "@/lib/queries";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { env } from "@/lib/env";
import { googleAuthConfigured } from "@/lib/session";
import { AlertChannelsForm, DangerZone, MailboxManager, PlanCard, ProfileCard, SchedulingCard, TestOutreachCard } from "@/components/settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams?: { checkout?: string; gmail?: string; gmail_error?: string };
}) {
  const ws = await ensureDefaultWorkspace();
  const data = await getSettingsPageData(ws.id);
  const engineReady = Boolean(env.geminiApiKey);

  return (
    <AppShell active="settings">
      <PageHeader
        title="Workspace Settings"
        description="Connect sending accounts, route instant buyer reply notifications, and manage your monthly prospect plan."
      />

      {searchParams?.checkout === "success" ? (
        <div className="card mb-5 border-emerald-200 bg-emerald-50/80 px-5 py-3.5 text-sm font-medium text-emerald-800">
          Starter plan activated — 500 verified prospects/month unlocked.
        </div>
      ) : null}
      {searchParams?.gmail === "connected" ? (
        <div className="card mb-5 border-emerald-200 bg-emerald-50/80 px-5 py-3.5 text-sm font-medium text-emerald-800">
          Gmail connected — outreach will send from this inbox and replies are watched
          automatically.
        </div>
      ) : null}
      {searchParams?.gmail_error ? (
        <div className="card mb-5 border-rose-200 bg-rose-50/80 px-5 py-3.5 text-sm font-medium text-rose-700">
          {searchParams.gmail_error}
        </div>
      ) : null}

      <ProfileCard profile={data.profile} ownerEmail={data.owner.email} />

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <MailboxManager mailboxes={data.mailboxes} googleConfigured={googleAuthConfigured()} />
          <div className="card p-6">
            <h2 className="mb-1.5 font-display text-base font-semibold text-slate-900">
              Engine Capacity
            </h2>
            <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <Badge tone={engineReady ? "emerald" : "rose"}>
                {engineReady ? "Live Engine" : "Engine Offline"}
              </Badge>
              <span>
                {engineReady
                  ? `${data.usage.rpmLimit}/min · ${data.usage.rpdLimit}/day rate protection`
                  : "Add GEMINI_API_KEY in environment variables to enable live reasoning"}
              </span>
            </div>
            <Meter
              value={data.usage.requestsToday}
              max={data.usage.rpdLimit}
              label="Requests used today"
            />
            <p className="mt-3 font-mono text-[11px] tabular-nums text-slate-500">
              Engine: Max AI · {data.usage.tokensToday.toLocaleString()} tokens today ·
              batched scoring &amp; automatic quota protection
            </p>
          </div>
        </div>

        <div className="space-y-5">
          <AlertChannelsForm channels={data.settings.alertChannels} />
          <SchedulingCard schedulingLink={data.settings.schedulingLink} />
          <TestOutreachCard />
          <PlanCard
            planTier={data.workspace.planTier}
            quota={data.workspace.monthlyLeadQuota}
            used={data.workspace.leadsUsedThisMonth}
            stripeConfigured={data.envFlags.stripeConfigured}
          />
        </div>
      </div>

      <div className="mt-5">
        <DangerZone />
      </div>
    </AppShell>
  );
}
