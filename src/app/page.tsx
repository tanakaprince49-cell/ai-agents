import { env, resolveAiProviderName } from "@/lib/env";
import { LandingClient } from "@/components/landing-client";

export default function LandingPage() {
  const provider = resolveAiProviderName();
  return <LandingClient demoMode={env.demoMode} providerName={provider} />;
}
