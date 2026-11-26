import AppShell from "@/components/app-shell";
import { PageHeader } from "@/components/ui";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { env } from "@/lib/env";
import { OnboardingWizard } from "@/components/onboarding-wizard";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  await ensureDefaultWorkspace();
  return (
    <AppShell active="onboarding">
      <PageHeader
        title="New campaign"
        description="Paste your business URL — the AI extracts your offer, ideal customer profile, and buying-signal search queries."
      />
      <OnboardingWizard demoMode={env.demoMode} />
    </AppShell>
  );
}
