import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LandingClient } from "@/components/landing-client";
import { SESSION_COOKIE, verifySessionValue } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Public landing page — shown ONLY to visitors who are not signed in.
 * Signed-in users landing on "/" are taken straight to their dashboard.
 */
export default async function LandingPage() {
  const identity = await verifySessionValue(cookies().get(SESSION_COOKIE)?.value);
  if (identity) redirect("/dashboard");
  return <LandingClient modelName="Max AI" />;
}
