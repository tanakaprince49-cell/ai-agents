import Link from "next/link";
import { env, resolveAiProviderName } from "@/lib/env";
import { IconBolt, IconFire, IconMail, IconPulse, IconRocket } from "@/components/icons";

const FEATURES = [
  {
    icon: <IconRocket className="h-5 w-5" />,
    title: "Signal-based discovery",
    text: "AI reads your website, extracts your ideal customer profile, and hunts for businesses showing live buying signals — not just cold lists.",
  },
  {
    icon: <IconMail className="h-5 w-5" />,
    title: "Reputation-safe outreach",
    text: "Every address passes syntax, role/disposable, MX and suppression checks. Daily caps, business hours, jitter, and a 2% bounce auto-pause protect your sender score.",
  },
  {
    icon: <IconFire className="h-5 w-5" />,
    title: "Instant hot-lead alerts",
    text: "Replies are classified into 5 intents. Positive interest triggers an alert with the full thread, the hook that worked, and a suggested reply — within seconds.",
  },
];

export default function LandingPage() {
  const provider = resolveAiProviderName();
  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <header className="mb-16 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
            <IconPulse />
          </span>
          <span className="font-semibold tracking-tight text-slate-100">
            LeadPulse <span className="text-indigo-400">AI</span>
          </span>
        </div>
        <Link href="/dashboard" className="btn-secondary">
          Open dashboard
        </Link>
      </header>

      {env.demoMode ? (
        <div className="mb-8 rounded-xl border border-amber-800/50 bg-amber-950/40 px-4 py-3 text-sm text-amber-300">
          🧪 <strong>Demo Mode is ON</strong> — sample prospects, sandbox sending, and a one-click positive-reply
          simulator. No real emails will ever leave this machine. Set <code className="text-amber-200">DEMO_MODE=false</code> to go live.
        </div>
      ) : null}

      <section className="mb-14 text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-800/60 bg-indigo-950/40 px-3 py-1 text-xs text-indigo-300">
          <IconBolt className="h-3.5 w-3.5" />
          {provider === "gemini" ? "Powered by the Gemini API free tier" : "Offline Mock AI — zero API keys needed"}
        </div>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold leading-tight tracking-tight text-slate-50 sm:text-5xl">
          Your customers are already showing buying signals.
          <span className="bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent"> Find them first.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base text-slate-400">
          LeadPulse AI finds businesses that need you right now, verifies their emails, sends short
          personalized outreach you approve, and pings you the moment someone says &ldquo;interested&rdquo; — all
          on a $0 AI budget until you scale.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/onboarding" className="btn-primary px-5 py-2.5">
            <IconRocket /> Start onboarding — 2 minutes
          </Link>
          <Link href="/dashboard" className="btn-secondary px-5 py-2.5">
            Explore the demo
          </Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {FEATURES.map((f) => (
          <div key={f.title} className="card p-5">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
              {f.icon}
            </div>
            <h3 className="mb-1.5 text-sm font-semibold text-slate-100">{f.title}</h3>
            <p className="text-sm leading-relaxed text-slate-500">{f.text}</p>
          </div>
        ))}
      </section>

      <footer className="mt-16 text-center text-xs text-slate-600">
        LeadPulse AI — autonomous lead generation &amp; outreach · Next.js · Prisma · Gemini free tier
      </footer>
    </div>
  );
}
