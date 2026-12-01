"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { EASE_LIQUID } from "@/components/motion-primitives";

// Code-split: the decorative backdrop loads after first paint (pure eye
// candy, no SSR needed), and the below-the-fold sections parse/execute after
// the hero is interactive — their HTML is still server-rendered for SEO.
const LiquidOrbBackdrop = dynamic(
  () => import("@/components/liquid-orb-backdrop").then((m) => m.LiquidOrbBackdrop),
  { ssr: false },
);
const LandingBelowFold = dynamic(
  () => import("@/components/landing-below-fold").then((m) => m.LandingBelowFold),
);

export function LandingClient({ modelName }: { modelName: string }) {
  return (
    <div className="relative min-h-screen overflow-x-clip">
      <LiquidOrbBackdrop />

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="glass-surface sticky top-0 z-30 border-x-0 border-t-0 border-b border-blue-100/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <img
              src="/images/gdeck-logo.png"
              alt="gdeck logo"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg border border-blue-100 object-cover shadow-sm"
            />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              gdeck
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a
              href="#how-it-works"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-blue-600"
            >
              How It Works
            </a>
            <a
              href="#workflow"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-blue-600"
            >
              Workflow
            </a>
            <a
              href="#deliverability"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-blue-600"
            >
              Deliverability
            </a>
            <Link
              href="/dashboard"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-blue-600"
            >
              Workspace
            </Link>
          </nav>

          <div className="flex items-center shrink-0">
            <Link href="/onboarding" className="btn-primary px-4 py-2 text-xs sm:text-sm">
              Start Campaign
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 sm:pt-10 lg:pt-14">
        {/* Hero Section */}
        <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE_LIQUID }}
            className="flex flex-col justify-center py-2 lg:col-span-7"
          >
            <p className="mb-4 text-xs font-medium tracking-normal text-blue-700">
              Signal-based prospecting · Verified outreach · Instant buyer handoff
            </p>
            <h1
              className="max-w-2xl font-display font-bold leading-[1.08] tracking-tight text-slate-900"
              style={{ fontSize: "clamp(1.85rem, 8vw, 3.6rem)", textWrap: "balance" }}
            >
              Turn live buying signals into{" "}
              <span className="bg-gradient-to-r from-blue-600 to-sky-600 bg-clip-text text-transparent">
                booked sales conversations.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              gdeck finds businesses actively signaling they need your service today, verifies every
              decision-maker inbox before sending, writes concise outreach you approve in one
              click, and alerts you within seconds when a buyer replies.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
              <Link href="/onboarding" className="btn-primary justify-center px-6 py-3 text-sm sm:justify-start">
                Launch Your First Campaign
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/dashboard" className="btn-secondary justify-center px-5 py-3 text-sm sm:justify-start">
                Inspect Workspace
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.58, delay: 0.1, ease: EASE_LIQUID }}
            className="lg:col-span-5"
          >
            <div className="glass-surface relative h-full min-h-[340px] overflow-hidden rounded-3xl p-2">
              <div className="relative h-full w-full overflow-hidden rounded-2xl bg-gradient-to-br from-blue-50 to-white">
                <img
                  src="/images/hero-glass.jpg"
                  alt="Translucent frosted liquid glass architecture in daylight"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 via-slate-900/15 to-transparent" />
                <div className="absolute inset-x-4 bottom-4 rounded-2xl border border-white/50 bg-white/85 p-4 backdrop-blur-xl shadow-lg">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">Buyer Reply Captured</span>
                    <span className="font-mono tabular-nums text-blue-700">2 min ago</span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-slate-800">
                    &ldquo;Yes — we&apos;re looking at booking tools this week. Can we talk Thursday at
                    10am?&rdquo;
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    Sunset Valley Dental · Verified MX · Fit score 91
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Full-width 4-column guarantee strip below Hero */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.48, delay: 0.18, ease: EASE_LIQUID }}
          className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {[
            { value: "< 2 min", label: "From your URL to active buyer search queries" },
            { value: "4 checks", label: "Syntax, disposable, MX & suppression verification" },
            { value: "< 120 words", label: "Plain-text outreach tailored to each trigger" },
            { value: "2.0% guard", label: "Automatic campaign pause protects domain health" },
          ].map((item) => (
            <div key={item.label} className="card p-4">
              <p className="font-display text-xl font-bold tracking-tight tabular-nums text-blue-600">
                {item.value}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.label}</p>
            </div>
          ))}
        </motion.section>

        <LandingBelowFold modelName={modelName} />
      </main>

      <footer className="border-t border-blue-100/80 bg-white/50 py-8 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <img
              src="/images/gdeck-logo.png"
              alt="gdeck"
              referrerPolicy="no-referrer"
              className="h-5 w-5 rounded object-cover"
            />
            <span className="font-semibold text-slate-700">gdeck</span>
            <span>· Signal-driven customer acquisition</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/onboarding" className="hover:text-blue-600">
              New Campaign
            </Link>
            <Link href="/leads" className="hover:text-blue-600">
              Prospect Queue
            </Link>
            <Link href="/alerts" className="hover:text-blue-600">
              Interested Buyers
            </Link>
            <Link href="/settings" className="hover:text-blue-600">
              Settings
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
