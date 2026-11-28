"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Bell,
  Check,
  MailCheck,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { EASE_LIQUID, LiquidOrbBackdrop } from "@/components/motion-primitives";

const WORKFLOW_TABS = [
  {
    id: "discover",
    step: "01",
    title: "Signal Discovery",
    headline: "Find companies actively showing buying intent right now",
    summary:
      "Instead of scraping generic directories, gdeck reads your offer and hunts for real-world triggers—new job postings, missed-call complaints, outdated sites, or expansion announcements.",
    preview: {
      company: "Barton Springs Family Dental",
      meta: "Austin, TX · bartonspringsdental.com · Fit 91/100",
      signal: "Opened a second location and posted two front-desk hiring listings this week.",
      status: "Verified inbox ready",
    },
  },
  {
    id: "outreach",
    step: "02",
    title: "Approval Queue",
    headline: "Short, specific outreach you review before anything sends",
    summary:
      "Every message stays under 120 words, leads with the exact trigger we observed, and waits in your approval queue—or runs inside strict daily caps and business hours.",
    preview: {
      company: "To: Marcus Reyes (hello@bartonspringsdental.com)",
      meta: "Subject: Congrats on the second Austin location · 64 words",
      signal:
        "Hi Marcus — saw you're hiring front-desk staff for the new Barton Springs location. When clinics expand, missed calls usually spike during the transition. We set up automated missed-call textback in 7 days so new patient inquiries never go to voicemail. Worth a 5-minute chat Thursday?",
      status: "Awaiting one-click approval",
    },
  },
  {
    id: "alerts",
    step: "03",
    title: "Instant Buyer Alert",
    headline: "Respond within minutes the moment a prospect shows interest",
    summary:
      "Inbound replies are classified automatically. Interested buyers trigger an immediate alert to your dashboard, email, Slack, or Telegram with the full thread and a ready-to-send reply.",
    preview: {
      company: "Reply from Dr. Amelia Hart · Sunset Valley Dental",
      meta: "Intent: Positive Interest · Received 2 minutes ago",
      signal:
        "\"This is actually top of mind for us right now—we missed four new patient calls yesterday afternoon. Can you send times for a quick walkthrough tomorrow morning?\"",
      status: "Suggested reply drafted",
    },
  },
] as const;

export function LandingClient({
  demoMode,
  providerName,
}: {
  demoMode: boolean;
  providerName: string;
}) {
  const [activeTab, setActiveTab] = useState<(typeof WORKFLOW_TABS)[number]["id"]>("discover");
  const currentTab = WORKFLOW_TABS.find((t) => t.id === activeTab) ?? WORKFLOW_TABS[0];

  return (
    <div className="relative min-h-screen">
      <LiquidOrbBackdrop />

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="glass-surface sticky top-0 z-30 border-x-0 border-t-0 border-b border-blue-100/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-3.5">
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

      <main className="mx-auto max-w-6xl px-6 pb-20 pt-10 lg:pt-14">
        {demoMode ? (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_LIQUID }}
            className="glass-tint mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs text-slate-700"
          >
            <span>
              <strong className="font-semibold text-blue-800">Sandbox preview enabled</strong> — sample
              prospects, safe local sending, and simulated buyer replies are active.
            </span>
            <Link href="/dashboard" className="font-semibold text-blue-700 hover:underline">
              Explore workspace
            </Link>
          </motion.div>
        ) : null}

        {/* Hero Section */}
        <section className="grid items-stretch gap-8 lg:grid-cols-12">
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
              style={{ fontSize: "clamp(2.25rem, 4.1vw, 3.6rem)", textWrap: "balance" }}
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

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link href="/onboarding" className="btn-primary px-6 py-3 text-sm">
                Launch Your First Campaign
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/dashboard" className="btn-secondary px-5 py-3 text-sm">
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
          className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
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

        {/* 01-03 Capabilities Asymmetric Bento */}
        <section id="how-it-works" className="mt-20 scroll-mt-24">
          <div className="mb-8 max-w-2xl">
            <h2
              className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
              style={{ textWrap: "balance" }}
            >
              Built to convert buyers without burning your sender domain.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
              Every stage connects research, inbox verification, human-approved copy, and instant
              reply detection in one calm workspace.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <motion.div
              whileHover={{ y: -3 }}
              transition={{ duration: 0.2, ease: EASE_LIQUID }}
              className="card flex flex-col justify-between p-6 lg:col-span-2"
            >
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Search className="h-5 w-5" />
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  01. Reach buyers at the exact moment they have a problem
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
                  Paste your website URL once. gdeck maps your ideal customer profile, extracts
                  pain points your offer solves, and runs targeted live searches for businesses
                  showing active buying signals—never recycled cold lists.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-blue-100/80 pt-4 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-blue-600" />
                  Live website &amp; signal analysis
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-blue-600" />
                  Automatic fit scoring (0–100)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-blue-600" />
                  Zero duplicate outreach
                </span>
              </div>
            </motion.div>

            <motion.div
              whileHover={{ y: -3 }}
              transition={{ duration: 0.2, ease: EASE_LIQUID }}
              className="card flex flex-col justify-between p-6"
            >
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  02. Domain-safe delivery
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Every contact passes syntax, role-account, MX record, and opt-out checks. Built-in
                  warmup caps, business-hour scheduling, and randomized pacing keep replies landing in
                  the primary inbox.
                </p>
              </div>
              <p className="mt-6 border-t border-blue-100/80 pt-4 text-xs text-slate-500">
                Supports Gmail OAuth, SMTP/IMAP, and Sandbox testing
              </p>
            </motion.div>

            <motion.div
              whileHover={{ y: -3 }}
              transition={{ duration: 0.2, ease: EASE_LIQUID }}
              className="card flex flex-col justify-between p-6"
            >
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <MailCheck className="h-5 w-5" />
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  03. Approve every word, or run on autopilot
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Review crisp, natural emails in one queue and send with a single click—or switch to
                  Autopilot once your messaging converts.
                </p>
              </div>
              <p className="mt-6 border-t border-blue-100/80 pt-4 text-xs text-slate-500">
                Automatic opt-out footer &amp; instant suppression
              </p>
            </motion.div>

            <motion.div
              whileHover={{ y: -3 }}
              transition={{ duration: 0.2, ease: EASE_LIQUID }}
              className="card flex flex-col justify-between p-6 lg:col-span-2"
            >
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Bell className="h-5 w-5" />
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  04. Speed-to-lead alerts the second a buyer responds
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
                  Replies are classified into positive interest, questions, timing follow-ups,
                  opt-outs, or out-of-office notices. Hot leads route immediately to your dashboard,
                  email, Slack, Discord, or Telegram with a tailored follow-up ready to copy.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-blue-100/80 pt-4">
                <span className="text-xs text-slate-500">
                  Engine status: {providerName === "gemini" ? "Live reasoning active" : "Sandbox mode"}
                </span>
                <Link
                  href="/alerts"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  View Hot Leads inbox
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Interactive 3-Stage Mechanism Showcase */}
        <section id="workflow" className="mt-20 scroll-mt-24">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                See how a cold signal turns into a warm conversation
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Switch between stages to inspect the exact workflow inside gdeck.
              </p>
            </div>

            <div className="glass-tint flex flex-wrap gap-1 rounded-xl p-1">
              {WORKFLOW_TABS.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                      selected ? "text-blue-700" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="workflow-tab-indicator"
                        transition={{ duration: 0.24, ease: EASE_LIQUID }}
                        className="absolute inset-0 -z-10 rounded-lg bg-white shadow-sm"
                      />
                    ) : null}
                    {tab.step}. {tab.title}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card overflow-hidden p-6 sm:p-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentTab.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: EASE_LIQUID }}
                className="grid gap-8 lg:grid-cols-12 lg:items-center"
              >
                <div className="lg:col-span-5">
                  <p className="font-mono text-xs font-medium text-blue-600">
                    Stage {currentTab.step}
                  </p>
                  <h3 className="mt-2 font-display text-xl font-bold tracking-tight text-slate-900">
                    {currentTab.headline}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {currentTab.summary}
                  </p>
                  <div className="mt-6">
                    <Link href="/onboarding" className="btn-primary text-xs sm:text-sm">
                      Try this workflow now
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <div className="glass-tint rounded-2xl p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/70 pb-3">
                      <p className="font-display text-sm font-semibold text-slate-900">
                        {currentTab.preview.company}
                      </p>
                      <span className="text-xs font-semibold text-blue-700">
                        {currentTab.preview.status}
                      </span>
                    </div>
                    <p className="mt-3 text-xs text-slate-500">{currentTab.preview.meta}</p>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                      {currentTab.preview.signal}
                    </p>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        {/* Deliverability & Conversion Footer CTA */}
        <section id="deliverability" className="mt-20 grid gap-6 scroll-mt-24 lg:grid-cols-12">
          <div className="card p-6 sm:p-8 lg:col-span-7">
            <div className="mb-3 flex items-center gap-2 text-blue-600">
              <SlidersHorizontal className="h-4 w-4" />
              <span className="text-xs font-semibold">Deliverability Guardrails</span>
            </div>
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Built-in protection so every campaign stays healthy
            </h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {[
                {
                  title: "Per-mailbox daily caps",
                  desc: "Enforces warmup-safe daily send limits across every connected Gmail or SMTP account.",
                },
                {
                  title: "Business-hour pacing",
                  desc: "Sends exclusively within your configured local hours with randomized delays between emails.",
                },
                {
                  title: "Automatic opt-out handling",
                  desc: "Unsubscribe requests cancel pending drafts immediately and add the domain to suppression.",
                },
                {
                  title: "2% bounce circuit breaker",
                  desc: "Automatically pauses outreach if bounce rates climb so your sender score never suffers.",
                },
              ].map((item) => (
                <div key={item.title} className="border-t border-blue-100 pt-3">
                  <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-surface flex flex-col justify-between rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-6 text-white shadow-glow sm:p-8 lg:col-span-5">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                Ready to turn buyer intent into booked calls?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-blue-100">
                Launch your first campaign in under two minutes. Review your buyer profile, approve
                tailored emails, and respond to interested prospects first.
              </p>
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/onboarding"
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-blue-700 shadow-sm transition-transform hover:scale-[1.01] hover:bg-blue-50 active:scale-[0.98]"
              >
                Launch Free Campaign
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center whitespace-nowrap rounded-xl border border-white/35 bg-white/10 px-4 py-2.5 text-sm font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20"
              >
                Open Workspace
              </Link>
            </div>
          </div>
        </section>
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
