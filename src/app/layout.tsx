import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LeadPulse AI — Autonomous Lead Generation & Outreach",
  description:
    "Find customers automatically, reach out safely, and get instant alerts when a prospect replies with interest. Runs on the Gemini API free tier.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
