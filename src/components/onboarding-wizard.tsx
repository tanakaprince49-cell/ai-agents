"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Crosshair,
  Gift,
  Loader2,
  Rocket,
  Search,
  Send,
} from "lucide-react";
import { Badge } from "@/components/ui";
import { EASE_LIQUID } from "@/components/motion-primitives";

type Extraction = {
  offerSummary: string;
  valueProposition: string;
  icp: {
    industries: string[];
    companySize: string;
    geographies: string[];
    painPoints: string[];
    buyingSignals: string[];
  };
  searchQueries: string[];
};

const STEPS = [
  { label: "Business", icon: Building2 },
  { label: "Offer", icon: Gift },
  { label: "Customer", icon: Crosshair },
  { label: "Sending", icon: Send },
  { label: "Launch", icon: Rocket },
] as const;

const stepTransition = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.25, ease: EASE_LIQUID },
} as const;

/** POST JSON and parse the response defensively — a gateway timeout returns a
 *  plain-text/HTML error page, not JSON, so res.json() alone would crash. */
async function postJson(url: string, body: unknown, timeoutMs = 75_000) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new Error(
        "The server took too long to respond. The AI engine may be busy — please retry.",
      );
    }
    throw new Error("Network error — check your connection and try again.");
  }
  const text = await res.text();
  let json: { ok?: boolean; error?: string } & Record<string, unknown> | null = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(
      res.status === 504
        ? "The request timed out at the edge (504). The AI engine is likely busy — wait a few seconds and retry."
        : `Server error (${res.status}) — please retry.`,
    );
  }
  if (!res.ok || !json?.ok) throw new Error(json?.error ?? `Request failed (${res.status})`);
  return json;
}

export function OnboardingWizard() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);

  // ── Answers collected across the 5 steps ──
  const [businessName, setBusinessName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [offerDescription, setOfferDescription] = useState("");
  const [differentiator, setDifferentiator] = useState("");
  const [niche, setNiche] = useState("");
  const [location, setLocation] = useState("");
  const [senderName, setSenderName] = useState("");
  const [senderCompany, setSenderCompany] = useState("");
  const [approvalMode, setApprovalMode] = useState<"APPROVAL" | "AUTOPILOT">("APPROVAL");

  // ── Step 5: AI buyer profile + launch ──
  const [analyzing, setAnalyzing] = useState(false);
  const [scrapeOk, setScrapeOk] = useState<boolean | null>(null);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [queriesText, setQueriesText] = useState("");
  const [creating, setCreating] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [launchNote, setLaunchNote] = useState<string | null>(null);
  const analyzeStarted = useRef(false);

  const analyze = useCallback(async () => {
    setAnalyzing(true);
    setError(null);
    const payload = {
      websiteUrl: websiteUrl || undefined,
      offerDescription: [
        offerDescription,
        differentiator ? `What makes us different: ${differentiator}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      location,
      niche,
    };
    // The free Gemini tier queues requests under load — auto-retry once on a
    // timeout/edge error before bothering the user with a failure.
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const json = await postJson("/api/onboarding/analyze", payload, 75_000);
        if (json.businessName && !businessName) setBusinessName(json.businessName as string);
        setScrapeOk((json.scrape as { ok?: boolean } | undefined)?.ok ?? null);
        setExtraction(json.extraction as Extraction);
        setQueriesText((((json.extraction as Extraction).searchQueries) ?? []).join("\n"));
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : "";
        // Daily quota exhausted — retrying burns tokens for nothing. The
        // server message already carries the reset time; show it and stop.
        if (/quota|resumes at|resets at|daily/i.test(msg)) break;
        if (attempt === 1) break;
        if (/capacity|rate-limiting/i.test(msg)) {
          // Per-minute bucket is full — wait for the minute window to roll.
          await new Promise((r) => setTimeout(r, 20_000));
        } else if (/timed out|504|busy|Network error/i.test(msg)) {
          // Safe retry: if the first attempt actually succeeded server-side,
          // this one is served from the analysis cache — zero tokens spent.
          await new Promise((r) => setTimeout(r, 3_000));
        } else {
          break; // permanent error (bad key, invalid input) — show it now
        }
      }
    }
    if (lastError) setError(lastError instanceof Error ? lastError.message : String(lastError));
    setAnalyzing(false);
  }, [websiteUrl, offerDescription, differentiator, location, niche, businessName]);

  // Run the AI buyer-profile build automatically when the user reaches step 5.
  useEffect(() => {
    if (step === 5 && !analyzeStarted.current) {
      analyzeStarted.current = true;
      void analyze();
    }
  }, [step, analyze]);

  const next = () => {
    setError(null);
    if (step === 1 && !businessName.trim() && !websiteUrl.trim()) {
      setError("Tell us your business name or your website URL to continue.");
      return;
    }
    if (step === 2 && !offerDescription.trim()) {
      setError("Describe what you sell and who buys it — the AI uses this to target buyers.");
      return;
    }
    if (step === 3 && !niche.trim()) {
      setError("Which industry or niche are your best customers in?");
      return;
    }
    if (step === 4 && !senderName.trim()) {
      setError("Add the name your outreach emails should be signed with.");
      return;
    }
    setStep((s) => Math.min(5, s + 1));
  };

  const back = () => {
    setError(null);
    setStep((s) => Math.max(1, s - 1));
  };

  const launch = async () => {
    if (!extraction) return;
    setCreating(true);
    setError(null);
    try {
      const json = await postJson("/api/campaigns", {
        businessName: businessName || "My Business",
        websiteUrl: websiteUrl || null,
        location,
        niche,
        offerSummary: extraction.offerSummary,
        valueProposition: extraction.valueProposition,
        icp: extraction.icp,
        searchQueries: queriesText
          .split("\n")
          .map((q) => q.trim())
          .filter(Boolean),
        senderName: senderName || "Founder",
        senderCompany: senderCompany || businessName || "My Business",
        approvalMode,
      });

      // Immediately kick off the first real discovery run.
      setCreating(false);
      setDiscovering(true);
      setLaunchNote("Campaign saved — scanning for your first buyers…");
      try {
        const djson = await postJson(
          "/api/discovery/run",
          { campaignId: (json.campaign as { id: string }).id },
          75_000,
        );
        const s = djson.summary as {
          candidatesFound: number;
          qualified: number;
          verified: number;
          drafted: number;
        };
        setLaunchNote(
          `${s.candidatesFound} found · ${s.qualified} qualified · ${s.verified} verified · ${s.drafted} drafts ready — opening your queue…`,
        );
      } catch (err) {
        setLaunchNote(
          `${err instanceof Error ? err.message : String(err)} — opening your dashboard…`,
        );
      }
      setTimeout(() => router.push("/leads"), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setCreating(false);
      setDiscovering(false);
    }
  };

  const busy = creating || discovering;

  return (
    <div className="space-y-6">
      {/* Liquid glass stepper — 5 steps */}
      <div className="glass-tint inline-flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-4 py-3 text-xs">
        {STEPS.map((s, i) => {
          const n = i + 1;
          const active = step >= n;
          const completed = step > n;
          const Icon = s.icon;
          return (
            <div key={s.label} className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => completed && setStep(n)}
                disabled={!completed}
                className="flex items-center gap-2.5 disabled:cursor-default"
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[11px] font-semibold transition-colors ${
                    completed
                      ? "border-blue-600 bg-blue-600 text-white"
                      : active
                        ? "border-blue-500 bg-white text-blue-700 shadow-sm"
                        : "border-blue-200 bg-white/50 text-slate-400"
                  }`}
                >
                  {completed ? <Check className="h-3.5 w-3.5" /> : n}
                </span>
                <span
                  className={`hidden items-center gap-1.5 whitespace-nowrap font-medium sm:flex ${
                    active ? "text-slate-900" : "text-slate-500"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {s.label}
                </span>
              </button>
              {i < STEPS.length - 1 ? <span className="text-blue-200">/</span> : null}
            </div>
          );
        })}
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      ) : null}

      <AnimatePresence mode="wait">
        {/* ── Step 1 · Business basics ─────────────────────────────── */}
        {step === 1 ? (
          <motion.div key="step-1" {...stepTransition} className="card space-y-5 p-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                What business are we finding customers for?
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                gdeck scrapes your website to understand your offer automatically.
              </p>
            </div>
            <div>
              <label className="label">Business name</label>
              <input
                className="input"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Brightbook Booking"
                autoFocus
              />
            </div>
            <div>
              <label className="label">Website URL</label>
              <input
                className="input"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://yourbusiness.com"
              />
              <p className="mt-1.5 text-[11px] text-slate-500">
                No website yet? Leave it blank — you will describe the offer in the next step.
              </p>
            </div>
            <StepFooter
              hint="Your site is only used to understand your business — nothing is ever sent."
              onNext={next}
              nextLabel="Continue"
            />
          </motion.div>
        ) : null}

        {/* ── Step 2 · Your offer ──────────────────────────────────── */}
        {step === 2 ? (
          <motion.div key="step-2" {...stepTransition} className="card space-y-5 p-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                What do you sell, and who buys it?
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                One or two plain sentences — the AI turns this into a targeting strategy.
              </p>
            </div>
            <div>
              <label className="label">Your offer</label>
              <textarea
                className="input min-h-24"
                value={offerDescription}
                onChange={(e) => setOfferDescription(e.target.value)}
                placeholder="Example: We install automated booking and missed-call textback for dental clinics so front desks never lose new patients."
                autoFocus
              />
            </div>
            <div>
              <label className="label">What makes you different? (optional)</label>
              <input
                className="input"
                value={differentiator}
                onChange={(e) => setDifferentiator(e.target.value)}
                placeholder="Live in 7 days, no new software to learn"
              />
            </div>
            <StepFooter
              hint="Specific beats clever — mention the buyer and the outcome."
              onBack={back}
              onNext={next}
              nextLabel="Continue"
            />
          </motion.div>
        ) : null}

        {/* ── Step 3 · Ideal customer ──────────────────────────────── */}
        {step === 3 ? (
          <motion.div key="step-3" {...stepTransition} className="card space-y-5 p-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Who is your ideal customer?
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Discovery searches for businesses in this market showing live buying signals.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Industry / niche</label>
                <input
                  className="input"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="Dental clinics"
                  autoFocus
                />
              </div>
              <div>
                <label className="label">Geography / city</label>
                <input
                  className="input"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Harare — or Austin, TX"
                />
              </div>
            </div>
            <StepFooter
              hint="Narrower targets mean higher-intent prospects and better reply rates."
              onBack={back}
              onNext={next}
              nextLabel="Continue"
            />
          </motion.div>
        ) : null}

        {/* ── Step 4 · Sender & sending mode ───────────────────────── */}
        {step === 4 ? (
          <motion.div key="step-4" {...stepTransition} className="card space-y-5 p-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                How should outreach go out?
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Emails are signed by you and sent from a mailbox you connect in Settings.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Your first name (email sign-off)</label>
                <input
                  className="input"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Tanaka"
                  autoFocus
                />
              </div>
              <div>
                <label className="label">Sending company (optional)</label>
                <input
                  className="input"
                  value={senderCompany}
                  onChange={(e) => setSenderCompany(e.target.value)}
                  placeholder={businessName || "Same as business name"}
                />
              </div>
            </div>
            <div>
              <label className="label">Sending mode</label>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    {
                      value: "APPROVAL",
                      title: "Review every email",
                      desc: "AI drafts land in your queue — nothing sends until you approve it.",
                    },
                    {
                      value: "AUTOPILOT",
                      title: "Autopilot",
                      desc: "Sends automatically within daily caps, business hours, and bounce protection.",
                    },
                  ] as const
                ).map((opt) => {
                  const selected = approvalMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setApprovalMode(opt.value)}
                      className={`rounded-xl border p-4 text-left transition-all ${
                        selected
                          ? "border-blue-500 bg-blue-50/80 shadow-sm ring-2 ring-blue-500/20"
                          : "border-blue-200/75 bg-white/70 hover:border-blue-300 hover:bg-white"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">{opt.title}</span>
                        {selected ? <Check className="h-4 w-4 text-blue-600" /> : null}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-slate-600">
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <StepFooter
              hint="You can switch modes anytime from the campaign settings."
              onBack={back}
              onNext={next}
              nextLabel="Build My Buyer Profile"
            />
          </motion.div>
        ) : null}

        {/* ── Step 5 · Review & launch ─────────────────────────────── */}
        {step === 5 ? (
          <motion.div key="step-5" {...stepTransition} className="space-y-5">
            {analyzing ? (
              <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                <p className="mt-4 font-display text-base font-semibold text-slate-900">
                  Building your buyer profile…
                </p>
                <p className="mt-1.5 max-w-md text-sm text-slate-600">
                  Reading your website, mapping your ideal customer, and writing live
                  buying-signal search queries.
                </p>
                <p className="mt-3 max-w-md text-xs text-slate-500">
                  Google&apos;s free tier can queue requests for up to ~45 seconds — hang tight,
                  we retry automatically.
                </p>
              </div>
            ) : null}

            {!analyzing && !extraction ? (
              <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
                <p className="font-display text-base font-semibold text-slate-900">
                  We could not build the profile
                </p>
                <p className="mt-1.5 max-w-md text-sm text-slate-600">
                  {error ??
                    "The AI engine is unreachable — check that GEMINI_API_KEY is set, then try again."}
                </p>
                <div className="mt-5 flex gap-2.5">
                  <button className="btn-secondary" onClick={back}>
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </button>
                  <button className="btn-primary" onClick={analyze}>
                    Retry Analysis
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}

            {!analyzing && extraction ? (
              <>
                <div className="card p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      {businessName || "Your Business"}
                    </h2>
                    {scrapeOk === false ? (
                      <Badge tone="amber">Built from your offer summary</Badge>
                    ) : (
                      <Badge tone="emerald">Buyer strategy ready</Badge>
                    )}
                  </div>
                  <div className="space-y-4">
                    <div>
                      <label className="label">Offer summary</label>
                      <textarea
                        className="input min-h-20"
                        value={extraction.offerSummary}
                        onChange={(e) =>
                          setExtraction({ ...extraction, offerSummary: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className="label">Core value proposition</label>
                      <textarea
                        className="input min-h-20"
                        value={extraction.valueProposition}
                        onChange={(e) =>
                          setExtraction({ ...extraction, valueProposition: e.target.value })
                        }
                      />
                    </div>
                  </div>
                </div>

                <div className="card p-6">
                  <h2 className="mb-4 font-display text-base font-semibold text-slate-900">
                    Ideal Customer Profile
                  </h2>
                  <div className="grid gap-4 text-xs sm:grid-cols-2">
                    <div className="glass-tint rounded-xl p-4">
                      <p className="mb-2 font-semibold text-slate-800">Target Industries</p>
                      <ul className="space-y-1 text-slate-600">
                        {extraction.icp.industries.map((s, i) => (
                          <li key={i}>· {s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="glass-tint rounded-xl p-4">
                      <p className="mb-2 font-semibold text-slate-800">Pain Points Addressed</p>
                      <ul className="space-y-1 text-slate-600">
                        {extraction.icp.painPoints.map((s, i) => (
                          <li key={i}>· {s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="glass-tint rounded-xl p-4">
                      <p className="mb-2 font-semibold text-slate-800">Buying Signals to Track</p>
                      <ul className="space-y-1 text-slate-600">
                        {extraction.icp.buyingSignals.map((s, i) => (
                          <li key={i}>· {s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="glass-tint rounded-xl p-4">
                      <p className="mb-2 font-semibold text-slate-800">Account Parameters</p>
                      <p className="text-slate-600">
                        Company size: {extraction.icp.companySize || "—"}
                      </p>
                      <p className="mt-1 text-slate-600">
                        Regions: {extraction.icp.geographies.join(", ") || "—"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="card p-6">
                  <label className="label">
                    Buying-signal search queries (one per line, editable)
                  </label>
                  <textarea
                    className="input min-h-36 font-mono text-xs"
                    value={queriesText}
                    onChange={(e) => setQueriesText(e.target.value)}
                  />
                  {launchNote ? (
                    <p className="mt-4 text-xs font-medium text-blue-700">{launchNote}</p>
                  ) : null}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-blue-100/80 pt-4">
                    <p className="text-xs text-slate-500">
                      Launching runs a live scan: discover → verify → draft outreach
                      {approvalMode === "APPROVAL" ? " for your review" : " and queue sends"}.
                    </p>
                    <div className="flex gap-2.5">
                      <button className="btn-secondary" onClick={back} disabled={busy}>
                        <ArrowLeft className="h-4 w-4" />
                        Back
                      </button>
                      <button className="btn-primary" onClick={launch} disabled={busy}>
                        <Search className="h-4 w-4" />
                        {creating
                          ? "Saving Campaign…"
                          : discovering
                            ? "Scanning for Buyers…"
                            : "Save & Find First Prospects"}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function StepFooter({
  hint,
  onBack,
  onNext,
  nextLabel,
}: {
  hint: string;
  onBack?: () => void;
  onNext: () => void;
  nextLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-100/80 pt-4">
      <p className="max-w-md text-xs text-slate-500">{hint}</p>
      <div className="flex gap-2.5">
        {onBack ? (
          <button className="btn-secondary" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
        ) : null}
        <button className="btn-primary" onClick={onNext}>
          {nextLabel}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
