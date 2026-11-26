"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui";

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

  // Step 1 inputs
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [offerDescription, setOfferDescription] = useState("");
  const [location, setLocation] = useState("");
  const [niche, setNiche] = useState("");
  const [senderName, setSenderName] = useState("");

  // Step 2 results (editable)
  const [businessName, setBusinessName] = useState("");
  const [scrapeOk, setScrapeOk] = useState<boolean | null>(null);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [queriesText, setQueriesText] = useState("");
  const [approvalMode, setApprovalMode] = useState<"APPROVAL" | "AUTOPILOT">("APPROVAL");

  // Step 3
  const [creating, setCreating] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [discoveryNote, setDiscoveryNote] = useState<string | null>(null);

  const analyze = async () => {
    setAnalyzing(true);
    setError(null);
    try {
      if (!websiteUrl && !offerDescription) {
        throw new Error("Enter your website URL or a short description of your offer");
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
          searchQueries: queriesText.split("\n").map((q) => q.trim()).filter(Boolean),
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
        `${s.candidatesFound} found → ${s.qualified} qualified → ${s.verified} verified → ${s.drafted} drafts ready`,
      );
      setTimeout(() => router.push("/leads"), 1200);
    } catch (err) {
      setDiscoveryNote(err instanceof Error ? err.message : String(err));
      setDiscovering(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Stepper */}
      <div className="flex items-center gap-2 text-xs">
        {["Your business", "AI strategy review", "First discovery"].map((label, i) => (
          <div key={label} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                step >= i + 1
                  ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                  : "border-slate-700 text-slate-500"
              }`}
            >
              {i + 1}
            </span>
            <span className={step >= i + 1 ? "text-slate-300" : "text-slate-600"}>{label}</span>
            {i < 2 ? <span className="mx-1 text-slate-700">→</span> : null}
          </div>
        ))}
      </div>

      {error ? (
        <div className="rounded-lg border border-rose-900/60 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-300">{error}</div>
      ) : null}

      {/* Step 1 */}
      {step === 1 ? (
        <div className="card space-y-4 p-5">
          <div>
            <label className="label">Your website URL (or paste a description below)</label>
            <input
              className="input"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://yourbusiness.com"
            />
          </div>
          <div>
            <label className="label">Or describe your offer in a sentence or two</label>
            <textarea
              className="input min-h-20"
              value={offerDescription}
              onChange={(e) => setOfferDescription(e.target.value)}
              placeholder="e.g. We build websites and booking systems for local clinics. Clinics lose patients when calls go unanswered."
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label">Target location</label>
              <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Austin, TX" />
            </div>
            <div>
              <label className="label">Target niche</label>
              <input className="input" value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="dental clinics" />
            </div>
            <div>
              <label className="label">Your name (email sign-off)</label>
              <input className="input" value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="Alex" />
            </div>
          </div>
          <div className="flex items-center justify-between">
            {demoMode ? (
              <p className="text-[11px] text-amber-300/80">Demo Mode: the mock AI fills in a realistic example instantly.</p>
            ) : (
              <p className="text-[11px] text-slate-500">Uses 1 Gemini request to read your site and design the outbound strategy.</p>
            )}
            <button className="btn-primary" onClick={analyze} disabled={analyzing}>
              {analyzing ? "AI is analyzing…" : "Analyze with AI →"}
            </button>
          </div>
        </div>
      ) : null}

      {/* Step 2 */}
      {step === 2 && extraction ? (
        <div className="space-y-4">
          <div className="card p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-200">{businessName}</h2>
              {scrapeOk === false ? (
                <Badge tone="amber">scrape unavailable — using your description</Badge>
              ) : (
                <Badge tone="emerald">AI extraction complete</Badge>
              )}
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <label className="label">Offer summary (editable)</label>
                <textarea
                  className="input min-h-16"
                  value={extraction.offerSummary}
                  onChange={(e) => setExtraction({ ...extraction, offerSummary: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Value proposition (editable)</label>
                <textarea
                  className="input min-h-16"
                  value={extraction.valueProposition}
                  onChange={(e) => setExtraction({ ...extraction, valueProposition: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-200">Ideal Customer Profile</h2>
            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                <p className="mb-1.5 font-medium text-slate-300">Industries</p>
                {extraction.icp.industries.map((s, i) => <p key={i} className="text-slate-500">• {s}</p>)}
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                <p className="mb-1.5 font-medium text-slate-300">Pain points we solve</p>
                {extraction.icp.painPoints.map((s, i) => <p key={i} className="text-slate-500">• {s}</p>)}
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                <p className="mb-1.5 font-medium text-slate-300">Buying signals to hunt for</p>
                {extraction.icp.buyingSignals.map((s, i) => <p key={i} className="text-slate-500">• {s}</p>)}
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                <p className="mb-1.5 font-medium text-slate-300">Profile</p>
                <p className="text-slate-500">Size: {extraction.icp.companySize || "—"}</p>
                <p className="text-slate-500">Geos: {extraction.icp.geographies.join(", ") || "—"}</p>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <label className="label">Search queries targeting buying signals (one per line, editable)</label>
            <textarea
              className="input min-h-36 font-mono text-xs"
              value={queriesText}
              onChange={(e) => setQueriesText(e.target.value)}
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-400">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-700 bg-slate-900"
                  checked={approvalMode === "AUTOPILOT"}
                  onChange={(e) => setApprovalMode(e.target.checked ? "AUTOPILOT" : "APPROVAL")}
                />
                Autopilot (send without per-email approval — safety caps still enforced)
              </label>
              <div className="flex gap-2">
                <button className="btn-secondary" onClick={() => setStep(1)}>← Back</button>
                <button className="btn-primary" onClick={createCampaign} disabled={creating}>
                  {creating ? "Creating…" : "Create campaign →"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Step 3 */}
      {step === 3 ? (
        <div className="card p-6 text-center">
          <p className="text-lg font-semibold text-slate-100">Campaign created 🎉</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            Now run the first discovery: the AI will search, scrape, score, and verify your first batch of
            signal-based prospects, and draft their emails.
          </p>
          {discoveryNote ? <p className="mt-3 text-xs text-indigo-300">{discoveryNote} — opening your lead queue…</p> : null}
          <div className="mt-5 flex items-center justify-center gap-2">
            <button className="btn-primary" onClick={runFirstDiscovery} disabled={discovering}>
              {discovering ? "Running pipeline…" : "🚀 Run first discovery"}
            </button>
            <button className="btn-secondary" onClick={() => router.push("/leads")} disabled={discovering}>
              Skip to leads
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
