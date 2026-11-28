import type { Metadata } from "next";
import "./globals.css";
import { MotionRoot } from "@/components/motion-primitives";

export const metadata: Metadata = {
  title: "gdeck — Turn Buying Signals Into Booked Sales Conversations",
  description:
    "Identify high-intent buyers, verify decision-maker emails, send personalized outreach you approve, and close interested replies faster.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/images/gdeck-logo.png", type: "image/png", sizes: "256x256" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [{ url: "/images/gdeck-logo.png", type: "image/png" }],
  },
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
