import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "gdeck — Turn Buying Signals Into Booked Sales Conversations",
    short_name: "gdeck",
    description:
      "AI sales agent: finds businesses showing live buying signals, verifies decision-maker emails, sends personalized outreach, and alerts you when buyers reply.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f9fe",
    theme_color: "#2563eb",
    icons: [
      {
        src: "/images/gdeck-logo.png",
        sizes: "256x256",
        type: "image/png",
      },
    ],
  };
}
