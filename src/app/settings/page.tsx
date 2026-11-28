import AppShell from "@/components/app-shell";
import { Badge, Meter, PageHeader } from "@/components/ui";
import { getSettingsPageData } from "@/lib/queries";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { env, resolveAiProviderName } from "@/lib/env";
import { AlertChannelsForm, MailboxManager, PlanCard } from "@/components/settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams?: { checkout?: string };
}) {
  const ws = await ensureDefaultWorkspace();
  const data = await getSettingsPageData(ws.id);
  const provider = resolveAiProviderName();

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
      {searchParams?.checkout === "demo_upgrade" ? (
        <div className="card mb-5 border-blue-200 bg-blue-50/80 px-5 py-3.5 text-sm font-medium text-blue-800">
          Sandbox upgrade preview available below.
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <MailboxManager mailboxes={data.mailboxes} />
          <div className="card p-6">
            <h2 className="mb-1.5 font-display text-base font-semibold text-slate-900">
              Engine Capacity
            </h2>
            <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <Badge tone={provider === "gemini" ? "emerald" : "sky"}>
                {provider === "gemini" ? "Live Engine" : "Sandbox Mode"}
              </Badge>
              <span>
                {provider === "gemini"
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
              Model: {env.geminiModel} · {data.usage.tokensToday.toLocaleString()} tokens today ·
              batched scoring &amp; automatic backoff
            </p>
          </div>
        </div>

        <div className="space-y-5">
          <AlertChannelsForm channels={data.settings.alertChannels} />
          <PlanCard
            planTier={data.workspace.planTier}
            quota={data.workspace.monthlyLeadQuota}
            used={data.workspace.leadsUsedThisMonth}
            stripeConfigured={data.envFlags.stripeConfigured}
            demoMode={data.envFlags.demoMode}
          />
        </div>
      </div>

      <div className="card mt-5 p-6">
        <h2 className="mb-3 font-display text-base font-semibold text-slate-900">
          Integration Readiness
        </h2>
        <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
          {[
            ["GEMINI_API_KEY", data.envFlags.geminiConfigured],
            ["SERPER_API_KEY", data.envFlags.serperConfigured],
            ["GMAIL_REFRESH_TOKEN", data.envFlags.gmailConfigured],
            ["SMTP_HOST", data.envFlags.smtpConfigured],
            ["STRIPE_SECRET_KEY", data.envFlags.stripeConfigured],
            ["APP_PASSWORD", data.envFlags.authEnabled],
            ["GOOGLE_CLIENT_ID", data.envFlags.googleAuthEnabled],
            ["DEMO_MODE", data.envFlags.demoMode],
          ].map(([key, on]) => (
            <div
              key={key as string}
              className="glass-tint flex items-center justify-between gap-2 rounded-xl px-3 py-2.5"
            >
              <span className="truncate font-mono text-[11px] text-slate-700">
                {key as string}
              </span>
              <span
                className={`text-[11px] font-semibold ${
                  on ? "text-emerald-700" : "text-slate-400"
                }`}
              >
                {on ? "Set" : "Unset"}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          API keys stay in server environment variables. Mailbox credentials added above are
          encrypted with AES-256-GCM before storage.
        </p>
      </div>
    </AppShell>
  );
}
