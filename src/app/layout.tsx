import type { Metadata, Viewport } from "next";
import "./globals.css";
import { MotionRoot } from "@/components/motion-primitives";

const SITE_URL = "https://www.gdeck.org";
const SITE_NAME = "gdeck";
const TAGLINE = "Turn Buying Signals Into Booked Sales Conversations";
const DESCRIPTION =
  "gdeck is an AI sales agent that finds businesses showing live buying signals, verifies decision-maker emails, sends short personalized outreach from your own inbox, and alerts you the moment a buyer replies. Free plan — no credit card.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — ${TAGLINE}`,
    template: `%s · ${SITE_NAME}`,
  },
  description: TAGLINE + ". " + DESCRIPTION,
  keywords: [
    "AI sales agent",
    "lead generation",
    "cold email outreach",
    "buying signals",
    "sales prospecting",
    "AI SDR",
    "email outreach automation",
    "B2B lead generation",
    "sales automation",
    "prospect discovery",
    "reply detection",
    "gdeck",
  ],
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "Sales software",
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_NAME} — ${TAGLINE}`,
    description: DESCRIPTION,
    images: [
      {
        url: "/images/og-cover.jpg",
        width: 1200,
        height: 630,
        alt: "gdeck — AI sales agent that turns buying signals into booked sales conversations",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — ${TAGLINE}`,
    description: DESCRIPTION,
    images: ["/images/og-cover.jpg"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/images/gdeck-logo.png", type: "image/png", sizes: "256x256" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [{ url: "/images/gdeck-logo.png", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f6f9fe",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen overflow-x-hidden">
        <MotionRoot>{children}</MotionRoot>
      </body>
    </html>
  );
}
