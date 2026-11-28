import Link from "next/link";
import { db } from "@/lib/db";
import { getAiUsageToday } from "@/lib/ai/rate-limiter";
import { ensureDefaultWorkspace, ensureSandboxMailbox } from "@/lib/workspace";
import { env } from "@/lib/env";
import { resolveAiProviderName } from "@/lib/env";
import { IconDashboard, IconFire, IconLeads, IconPulse, IconRocket, IconSettings } from "@/components/icons";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: IconDashboard, key: "dashboard" },
  { href: "/leads", label: "Leads & Queue", icon: IconLeads, key: "leads" },
  { href: "/alerts", label: "Hot Leads", icon: IconFire, key: "alerts" },
  { href: "/settings", label: "Settings & Billing", icon: IconSettings, key: "settings" },
];

export default async function AppShell({
  active,
  children,
}: {
  active: string;
  children: React.ReactNode;
}) {
  const ws = await ensureDefaultWorkspace();
  await ensureSandboxMailbox(ws.id);
  const [openAlerts, usage] = await Promise.all([
    db.leadReplyAlert.count({ where: { workspaceId: ws.id, acknowledgedAt: null } }),
    getAiUsageToday(),
  ]);
  const provider = resolveAiProviderName();

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-slate-800 bg-slate-950/80 px-3 py-4">
        <Link href="/dashboard" className="mb-6 flex items-center gap-2 px-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
            <IconPulse />
          </span>
          <span className="text-sm font-semibold tracking-tight text-slate-100">
            gdeck
          </span>
        </Link>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.key;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-indigo-500/10 text-indigo-300"
                    : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                }`}
              >
                <Icon />
                <span className="flex-1">{item.label}</span>
                {item.key === "alerts" && openAlerts > 0 ? (
                  <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {openAlerts}
                  </span>
                ) : null}
              </Link>
            );
          })}

          <Link
            href="/onboarding"
            className={`mt-1 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active === "onboarding"
                ? "bg-indigo-500/10 text-indigo-300"
                : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
            }`}
          >
            <IconRocket />
            New Campaign
          </Link>
        </nav>

        <div className="mt-auto space-y-3 px-2">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>AI quota today</span>
              <span>{usage.requestsToday}/{usage.rpdLimit}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full ${usage.requestsToday / usage.rpdLimit > 0.8 ? "bg-amber-500" : "bg-indigo-500"}`}
                style={{ width: `${Math.min(100, (usage.requestsToday / usage.rpdLimit) * 100)}%` }}
              />
            </div>
            <p className="mt-2 text-[10px] text-slate-500">
              {provider === "gemini" ? `Gemini · ${env.geminiModel}` : "Mock AI (offline demo)"} · {usage.rpmLimit}/min limit
            </p>
          </div>

          {env.demoMode ? (
            <div className="rounded-lg border border-amber-800/50 bg-amber-950/40 px-3 py-2 text-[11px] text-amber-300">
              🧪 <strong>Demo Mode</strong> — no real emails are sent
            </div>
          ) : (
            <div className="rounded-lg border border-emerald-800/50 bg-emerald-950/40 px-3 py-2 text-[11px] text-emerald-300">
              ● Live mode — real sending enabled
            </div>
          )}

          {process.env.APP_PASSWORD ? (
            <a
              href="/api/auth/logout"
              className="block rounded-lg px-3 py-1.5 text-center text-[11px] text-slate-500 hover:bg-slate-900 hover:text-slate-300"
            >
              Sign out
            </a>
          ) : null}
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-6 py-6 lg:px-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
