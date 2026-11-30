import type { Metadata } from "next";
import AppShell from "@/components/app-shell";
import { Badge, PageHeader } from "@/components/ui";
import { getSettingsPageData } from "@/lib/queries";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { env } from "@/lib/env";
import { googleAuthConfigured } from "@/lib/session";
import { AlertChannelsForm, CompetitorsCard, DailySendLimitCard, DangerZone, MailboxManager, ProfileCard, SchedulingCard, SendingModeCard, TestOutreachCard } from "@/components/settings-client";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams?: { checkout?: string; gmail?: string; gmail_error?: string };
}) {
  const ws = await ensureDefaultWorkspace();
  const data = await getSettingsPageData(ws.id);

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

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <MailboxManager mailboxes={data.mailboxes} googleConfigured={googleAuthConfigured()} maxDailyLimit={env.maxMailboxDailyLimit} />
          <SendingModeCard campaign={data.campaign} />
          <DailySendLimitCard
            current={Math.min(
              data.settings.safety.dailyLimit ?? env.mailboxDailyLimitDefault,
              env.maxMailboxDailyLimit,
            )}
            max={env.maxMailboxDailyLimit}
            sentToday={data.mailboxes.reduce((acc, m) => acc + m.sentToday, 0)}
          />
        </div>

        <div className="space-y-5">
          <AlertChannelsForm channels={data.settings.alertChannels} />
          <SchedulingCard schedulingLink={data.settings.schedulingLink} />
          <CompetitorsCard competitors={data.settings.competitors} />
          <TestOutreachCard />
        </div>
      </div>

      <div className="mt-5">
        <DangerZone />
      </div>
    </AppShell>
  );
}
