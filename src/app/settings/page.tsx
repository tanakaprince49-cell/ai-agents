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
        title="Settings & Billing"
        description="Mailboxes, alert channels, AI engine status, and your plan."
      />

      {searchParams?.checkout === "success" ? (
        <div className="card mb-4 border-emerald-800/60 px-4 py-3 text-sm text-emerald-300">
          ✓ Checkout complete — welcome to Starter!
        </div>
      ) : null}
      {searchParams?.checkout === "demo_upgrade" ? (
        <div className="card mb-4 border-indigo-800/60 px-4 py-3 text-sm text-indigo-300">
          Demo upgrade available — click the upgrade button below to simulate it locally.
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <MailboxManager mailboxes={data.mailboxes} />
          <div className="card p-5">
            <h2 className="mb-1 text-sm font-semibold text-slate-200">AI engine</h2>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <Badge tone={provider === "gemini" ? "emerald" : "sky"}>
                {provider === "gemini" ? "Gemini API" : "Mock AI (offline)"}
              </Badge>
              <span>{provider === "gemini" ? data.usage.rpmLimit + "/min · " + data.usage.rpdLimit + "/day free-tier limits" : "Zero keys, zero cost — add GEMINI_API_KEY to switch"}</span>
            </div>
            <Meter value={data.usage.requestsToday} max={data.usage.rpdLimit} label="Requests today" />
            <p className="mt-2 text-[10px] text-slate-600">
              Model: {env.geminiModel} · {data.usage.tokensToday.toLocaleString()} tokens today · batching: 5-10
              prospects per call · exponential backoff on 429
            </p>
          </div>
        </div>

        <div className="space-y-4">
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

      <div className="card mt-4 p-5">
        <h2 className="mb-2 text-sm font-semibold text-slate-200">Environment status</h2>
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3 lg:grid-cols-8">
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
            <div key={key as string} className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/50 px-2.5 py-2">
              <span className={on ? "text-emerald-400" : "text-slate-600"}>{on ? "●" : "○"}</span>
              <span className="text-slate-400">{key as string}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-slate-600">
          API keys live in <code>.env</code> and are never stored in the database. Mailbox credentials added
          here are AES-256-GCM encrypted with APP_ENCRYPTION_KEY.
        </p>
      </div>
    </AppShell>
  );
}
