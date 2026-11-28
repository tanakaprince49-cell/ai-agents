"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, Search } from "lucide-react";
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

export function OnboardingWizard({ demoMode }: { demoMode: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [websiteUrl, setWebsiteUrl] = useState("");
  const [offerDescription, setOfferDescription] = useState("");
  const [location, setLocation] = useState("");
  const [niche, setNiche] = useState("");
  const [senderName, setSenderName] = useState("");

  const [businessName, setBusinessName] = useState("");
  const [scrapeOk, setScrapeOk] = useState<boolean | null>(null);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [queriesText, setQueriesText] = useState("");
  const [approvalMode, setApprovalMode] = useState<"APPROVAL" | "AUTOPILOT">("APPROVAL");

  const [creating, setCreating] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [discoveryNote, setDiscoveryNote] = useState<string | null>(null);

  const analyze = async () => {
    setAnalyzing(true);
    setError(null);
    try {
      if (!websiteUrl && !offerDescription) {
        throw new Error("Enter your website URL or a short description of what you offer.");
      }
      const res = await fetch("/api/onboarding/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ websiteUrl, offerDescription, location, niche }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Analysis failed");

      setBusinessName(json.businessName || "My Business");
      setScrapeOk(json.scrape?.ok ?? null);
      setExtraction(json.extraction);
      setQueriesText((json.extraction.searchQueries ?? []).join("\n"));
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setAnalyzing(false);
    }
  };

  const createCampaign = async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          websiteUrl: websiteUrl || null,
          location,
          niche,
          offerSummary: extraction?.offerSummary,
          valueProposition: extraction?.valueProposition,
          icp: extraction?.icp,
          searchQueries: queriesText
            .split("\n")
            .map((q) => q.trim())
            .filter(Boolean),
          senderName: senderName || "Founder",
          senderCompany: businessName,
          approvalMode,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Failed to create campaign");
      setCampaignId(json.campaign.id);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  };

  const runFirstDiscovery = async () => {
    setDiscovering(true);
    setDiscoveryNote(null);
    try {
      const res = await fetch("/api/discovery/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Discovery failed");
      const s = json.summary;
      setDiscoveryNote(
        `${s.candidatesFound} found · ${s.qualified} qualified · ${s.verified} verified · ${s.drafted} drafts ready`,
      );
      setTimeout(() => router.push("/leads"), 1100);
    } catch (err) {
      setDiscoveryNote(err instanceof Error ? err.message : String(err));
      setDiscovering(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Liquid glass stepper */}
      <div className="glass-tint inline-flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-xs">
        {["1. Your Offer", "2. Buyer Profile & Queries", "3. Start Prospecting"].map((label, i) => {
          const active = step >= i + 1;
          const completed = step > i + 1;
          return (
            <div key={label} className="flex items-center gap-2.5">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[11px] font-semibold transition-colors ${
                  completed
                    ? "border-blue-600 bg-blue-600 text-white"
                    : active
                      ? "border-blue-500 bg-white text-blue-700 shadow-sm"
                      : "border-blue-200 bg-white/50 text-slate-400"
                }`}
              >
                {completed ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span
                className={`whitespace-nowrap font-medium ${
                  active ? "text-slate-900" : "text-slate-500"
                }`}
              >
                {label.slice(3)}
              </span>
              {i < 2 ? <span className="text-blue-200">/</span> : null}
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
        {step === 1 ? (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: EASE_LIQUID }}
            className="card space-y-5 p-6"
          >
            <div>
              <label className="label">Business website URL</label>
              <input
                className="input"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://yourbusiness.com"
              />
            </div>

            <div>
              <label className="label">Or describe what you sell and who buys it</label>
              <textarea
                className="input min-h-24"
                value={offerDescription}
                onChange={(e) => setOfferDescription(e.target.value)}
                placeholder="Example: We install automated booking and missed-call textback for dental clinics so front desks never lose new patients."
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="label">Target geography</label>
                <input
                  className="input"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Austin, TX"
                />
              </div>
              <div>
                <label className="label">Target industry</label>
                <input
                  className="input"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="Dental clinics"
                />
              </div>
              <div>
                <label className="label">Email sign-off name</label>
                <input
                  className="input"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Alex"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-100/80 pt-4">
              <p className="text-xs text-slate-500">
                {demoMode
                  ? "Sandbox mode active — safe sample data is used if external keys are not configured."
                  : "Builds your buyer profile and live search queries in one step."}
              </p>
              <button className="btn-primary" onClick={analyze} disabled={analyzing}>
                {analyzing ? "Building Buyer Profile…" : "Build Strategy"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        ) : null}

        {step === 2 && extraction ? (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: EASE_LIQUID }}
            className="space-y-5"
          >
            <div className="card p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {businessName}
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
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-blue-100/80 pt-4">
                <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-blue-300 text-blue-600 focus:ring-blue-500"
                    checked={approvalMode === "AUTOPILOT"}
                    onChange={(e) =>
                      setApprovalMode(e.target.checked ? "AUTOPILOT" : "APPROVAL")
                    }
                  />
                  Enable Autopilot sending (still honors daily limits and bounce protection)
                </label>
                <div className="flex gap-2.5">
                  <button className="btn-secondary" onClick={() => setStep(1)}>
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </button>
                  <button className="btn-primary" onClick={createCampaign} disabled={creating}>
                    {creating ? "Saving Campaign…" : "Save & Continue"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}

        {step === 3 ? (
          <motion.div
            key="step-3"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: EASE_LIQUID }}
            className="card px-6 py-12 text-center"
          >
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <Check className="h-6 w-6" />
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Campaign ready to find buyers
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
              Run your first scan now. gdeck will discover matching companies, verify their email
              inboxes, and draft personalized messages for your review.
            </p>
            {discoveryNote ? (
              <p className="mt-4 text-xs font-medium text-blue-700">
                {discoveryNote} — opening your prospect queue…
              </p>
            ) : null}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                className="btn-primary"
                onClick={runFirstDiscovery}
                disabled={discovering}
              >
                <Search className="h-4 w-4" />
                {discovering ? "Scanning for Buyers…" : "Find First Prospects"}
              </button>
              <button
                className="btn-secondary"
                onClick={() => router.push("/leads")}
                disabled={discovering}
              >
                Open Prospect Queue
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
