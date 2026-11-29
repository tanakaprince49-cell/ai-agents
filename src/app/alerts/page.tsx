import type { Metadata } from "next";
import AppShell from "@/components/app-shell";
import { PageHeader } from "@/components/ui";
import { getAlertsPageData } from "@/lib/queries";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { AlertsClient } from "@/components/alerts-client";

export const metadata: Metadata = {
  title: "Buyer Alerts",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const ws = await ensureDefaultWorkspace();
  const alerts = await getAlertsPageData(ws.id);

  return (
    <AppShell active="alerts">
      <PageHeader
        title="Interested Buyers"
        description="High-intent replies surfaced immediately — review the full conversation, the trigger that resonated, and a ready-to-send response."
      />
      <AlertsClient alerts={alerts} />
    </AppShell>
  );
}
