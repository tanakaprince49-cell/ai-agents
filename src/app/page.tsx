import { env } from "@/lib/env";
import { LandingClient } from "@/components/landing-client";

export default function LandingPage() {
  return <LandingClient modelName={env.geminiModel} />;
}
