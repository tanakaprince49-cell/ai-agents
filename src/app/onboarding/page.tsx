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
        title="Launch a Campaign"
        description="Share your website or offer — gdeck builds your ideal buyer profile, identifies live buying triggers, and prepares targeted search queries."
      />
      <OnboardingWizard demoMode={env.demoMode} />
    </AppShell>
  );
}
