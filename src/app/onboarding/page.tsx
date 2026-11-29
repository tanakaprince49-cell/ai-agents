import type { Metadata } from "next";
import AppShell from "@/components/app-shell";
import { PageHeader } from "@/components/ui";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { OnboardingWizard } from "@/components/onboarding-wizard";

export const metadata: Metadata = {
  title: "Campaign Setup",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  await ensureDefaultWorkspace();
  return (
    <AppShell active="onboarding">
      <PageHeader
        title="Launch a Campaign"
        description="Five quick questions — gdeck builds your ideal buyer profile, identifies live buying triggers, and prepares targeted search queries."
      />
      <OnboardingWizard />
    </AppShell>
  );
}
