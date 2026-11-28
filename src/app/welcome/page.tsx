import { redirect } from "next/navigation";
import { ensureDefaultWorkspace, getWorkspaceSettings } from "@/lib/workspace";
import { WelcomeWizard } from "@/components/welcome-wizard";

export const dynamic = "force-dynamic";

/** First-time home after Google sign-up. Completed profiles go to the dashboard. */
export default async function WelcomePage() {
  const ws = await ensureDefaultWorkspace();
  const profile = getWorkspaceSettings(ws).profile ?? {};
  if (profile.onboardedAt) redirect("/dashboard");
  return <WelcomeWizard profile={profile} />;
}
