import { db } from "@/lib/db";
import { getAiUsageToday } from "@/lib/ai/rate-limiter";
import { ensureDefaultWorkspace, getWorkspaceSettings } from "@/lib/workspace";
import { env } from "@/lib/env";
import { authGateEnabled } from "@/lib/session";
import { LiquidOrbBackdrop } from "@/components/motion-primitives";
import { SidebarNav } from "@/components/sidebar-nav";

export default async function AppShell({
  active,
  children,
}: {
  active: string;
  children: React.ReactNode;
}) {
  const ws = await ensureDefaultWorkspace();
  const [openAlerts, usage] = await Promise.all([
    db.leadReplyAlert.count({ where: { workspaceId: ws.id, acknowledgedAt: null } }),
    getAiUsageToday(),
  ]);
  const providerLabel = env.geminiApiKey
    ? `Live engine · ${env.geminiModel}`
    : "Engine offline — add GEMINI_API_KEY";
  const profile = getWorkspaceSettings(ws).profile ?? {};

  return (
    <div className="relative flex min-h-screen flex-col lg:flex-row">
      <LiquidOrbBackdrop />
      <SidebarNav
        active={active}
        openAlerts={openAlerts}
        requestsToday={usage.requestsToday}
        rpdLimit={usage.rpdLimit}
        rpmLimit={usage.rpmLimit}
        quotaResetAt={usage.quotaResetAt}
        providerLabel={providerLabel}
        profileName={profile.name ?? ""}
        profileImage={profile.image ?? ""}
        showLogout={authGateEnabled()}
      />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
