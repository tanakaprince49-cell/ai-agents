import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LandingClient } from "@/components/landing-client";
import { SESSION_COOKIE, verifySessionValue } from "@/lib/session";

export const dynamic = "force-dynamic";

const SITE_URL = "https://www.gdeck.org";

export const metadata: Metadata = {
  title: "gdeck — Turn Buying Signals Into Booked Sales Conversations",
  description:
    "gdeck's AI sales agent scans the web daily for businesses showing live buying signals, verifies decision-maker emails, drafts and sends short personalized outreach from your own inbox (safe daily caps for deliverability), and alerts you within seconds when a buyer replies. Free plan — sign in with Google.",
  alternates: { canonical: "/" },
};

/** Structured data so Google understands the product and can show rich results. */
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#org`,
      name: "gdeck",
      url: SITE_URL,
      logo: `${SITE_URL}/images/gdeck-logo.png`,
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "gdeck",
      publisher: { "@id": `${SITE_URL}/#org` },
    },
    {
      "@type": "SoftwareApplication",
      name: "gdeck",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url: SITE_URL,
      description:
        "AI sales agent that finds businesses showing live buying signals, verifies decision-maker emails, sends personalized outreach, and alerts you the moment a buyer replies.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        description: "Free plan — 1,000 prospects per month, no credit card required.",
      },
      featureList: [
        "Daily prospect discovery from live buying signals",
        "Email verification before every send",
        "AI-drafted personalized outreach with safe daily send limits",
        "Instant buyer-reply alerts",
        "Full Auto and Review-first sending modes",
        "Daily competitor research",
      ],
    },
  ],
};

/**
 * Public landing page — shown ONLY to visitors who are not signed in.
 * Signed-in users landing on "/" are taken straight to their dashboard.
 */
export default async function LandingPage() {
  const identity = await verifySessionValue(cookies().get(SESSION_COOKIE)?.value);
  if (identity) redirect("/dashboard");
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <LandingClient modelName="Max AI" />
    </>
  );
}
