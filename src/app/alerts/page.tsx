import AppShell from "@/components/app-shell";
import { PageHeader } from "@/components/ui";
import { getAlertsPageData } from "@/lib/queries";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { AlertsClient } from "@/components/alerts-client";

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const ws = await ensureDefaultWorkspace();
  const alerts = await getAlertsPageData(ws.id);

  return (
    <AppShell active="alerts">
      <PageHeader
        title="Hot Leads & Owner Alerts"
        description="Prospects who replied with interest — full thread, the exact trigger that hooked them, and an AI-suggested reply."
      />
      <AlertsClient alerts={alerts} />
    </AppShell>
  );
}
