"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Pencil,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui";
import { ExpandablePanel } from "@/components/motion-primitives";

export type CampaignView = {
  id: string;
  businessName: string;
  websiteUrl: string | null;
  location: string | null;
  niche: string | null;
  offerSummary: string;
  valueProposition: string | null;
  senderName: string | null;
  senderCompany: string | null;
  approvalMode: string;
  status: string;
  searchQueries: string[];
  icp: {
    industries?: string[];
    geographies?: string[];
    buyingSignals?: string[];
    painPoints?: string[];
    companySize?: string;
  };
  leadCount: number;
  lastDiscoveryAt: string | null;
  createdAt: string;
};

type FormState = {
  businessName: string;
  websiteUrl: string;
  location: string;
  niche: string;
  offerSummary: string;
  valueProposition: string;
  senderName: string;
  senderCompany: string;
  searchQueries: string; // one per line
  icpIndustries: string; // comma-separated
  icpGeographies: string;
  buyingSignals: string;
  painPoints: string;
  companySize: string;
  approvalMode: "APPROVAL" | "AUTOPILOT";
};

const EMPTY_FORM: FormState = {
  businessName: "",
  websiteUrl: "",
  location: "",
  niche: "",
  offerSummary: "",
  valueProposition: "",
  senderName: "",
  senderCompany: "",
  searchQueries: "",
  icpIndustries: "",
  icpGeographies: "",
  buyingSignals: "",
  painPoints: "",
  companySize: "",
  approvalMode: "AUTOPILOT",
};

function formFromCampaign(c: CampaignView): FormState {
  return {
    businessName: c.businessName,
    websiteUrl: c.websiteUrl ?? "",
    location: c.location ?? "",
    niche: c.niche ?? "",
    offerSummary: c.offerSummary,
    valueProposition: c.valueProposition ?? "",
    senderName: c.senderName ?? "",
    senderCompany: c.senderCompany ?? "",
    searchQueries: c.searchQueries.join("\n"),
    icpIndustries: (c.icp.industries ?? []).join(", "),
    icpGeographies: (c.icp.geographies ?? []).join(", "),
    buyingSignals: (c.icp.buyingSignals ?? []).join(", "),
    painPoints: (c.icp.painPoints ?? []).join(", "),
    companySize: c.icp.companySize ?? "",
    approvalMode: c.approvalMode === "APPROVAL" ? "APPROVAL" : "AUTOPILOT",
  };
}

const csv = (s: string) =>
  s.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 12);

function formToBody(f: FormState) {
  return {
    businessName: f.businessName,
    websiteUrl: f.websiteUrl,
    location: f.location,
    niche: f.niche,
    offerSummary: f.offerSummary,
    valueProposition: f.valueProposition,
    senderName: f.senderName,
    senderCompany: f.senderCompany,
    approvalMode: f.approvalMode,
    searchQueries: f.searchQueries
      .split("\n")
      .map((q) => q.trim())
      .filter(Boolean)
      .slice(0, 10),
    icp: {
      industries: csv(f.icpIndustries),
      geographies: csv(f.icpGeographies),
      buyingSignals: csv(f.buyingSignals),
      painPoints: csv(f.painPoints),
      companySize: f.companySize.trim() || undefined,
    },
  };
}

function CampaignForm({
  initial,
  busy,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: FormState;
  busy: boolean;
  submitLabel: string;
  onSubmit: (f: FormState) => void;
  onCancel: () => void;
}) {
  const [f, setF] = useState<FormState>(initial);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setF((prev) => ({ ...prev, [k]: v }));

  const valid = f.businessName.trim().length > 0 && f.offerSummary.trim().length > 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Business / campaign name *</label>
          <input
            className="input"
            value={f.businessName}
            onChange={(e) => set("businessName", e.target.value)}
            placeholder="e.g. Framerco — Webflow sites for clinics"
          />
        </div>
        <div>
          <label className="label">Website</label>
          <input
            className="input"
            value={f.websiteUrl}
            onChange={(e) => set("websiteUrl", e.target.value)}
            placeholder="https://yourbusiness.com"
          />
        </div>
        <div>
          <label className="label">Target location</label>
          <input
            className="input"
            value={f.location}
            onChange={(e) => set("location", e.target.value)}
            placeholder="e.g. San Francisco, Harare, worldwide"
          />
        </div>
        <div>
          <label className="label">Target niche</label>
          <input
            className="input"
            value={f.niche}
            onChange={(e) => set("niche", e.target.value)}
            placeholder="e.g. dental clinics, SaaS startups"
          />
        </div>
      </div>

      <div>
        <label className="label">What you offer *</label>
        <textarea
          className="input min-h-[72px]"
          value={f.offerSummary}
          onChange={(e) => set("offerSummary", e.target.value)}
          placeholder="What you sell, to whom, and the outcome — the AI drafts outreach from this."
        />
      </div>
      <div>
        <label className="label">Value proposition</label>
        <textarea
          className="input min-h-[56px]"
          value={f.valueProposition}
          onChange={(e) => set("valueProposition", e.target.value)}
          placeholder="Why you over alternatives — proof, numbers, guarantees."
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Sender name (sign-off)</label>
          <input
            className="input"
            value={f.senderName}
            onChange={(e) => set("senderName", e.target.value)}
            placeholder="Tanaka"
          />
        </div>
        <div>
          <label className="label">Sender company</label>
          <input
            className="input"
            value={f.senderCompany}
            onChange={(e) => set("senderCompany", e.target.value)}
            placeholder="Your company"
          />
        </div>
        <div>
          <label className="label">ICP industries (comma-separated)</label>
          <input
            className="input"
            value={f.icpIndustries}
            onChange={(e) => set("icpIndustries", e.target.value)}
            placeholder="dental, legal, ecommerce"
          />
        </div>
        <div>
          <label className="label">ICP company size</label>
          <input
            className="input"
            value={f.companySize}
            onChange={(e) => set("companySize", e.target.value)}
            placeholder="e.g. 2–20 employees"
          />
        </div>
        <div>
          <label className="label">Buying signals to look for</label>
          <input
            className="input"
            value={f.buyingSignals}
            onChange={(e) => set("buyingSignals", e.target.value)}
            placeholder="hiring, expanding, bad website"
          />
        </div>
        <div>
          <label className="label">Pain points you solve</label>
          <input
            className="input"
            value={f.painPoints}
            onChange={(e) => set("painPoints", e.target.value)}
            placeholder="slow site, no online bookings"
          />
        </div>
      </div>

      <div>
        <label className="label">Search queries (one per line — what the AI searches each morning)</label>
        <textarea
          className="input min-h-[72px] font-mono text-xs"
          value={f.searchQueries}
          onChange={(e) => set("searchQueries", e.target.value)}
          placeholder={"dental clinic \"now hiring\" San Francisco\nmedspa \"grand opening\" California"}
        />
        <p className="mt-1 text-[11px] text-slate-500">
          Target the businesses' own sites — job boards and directories are automatically
          filtered out. Up to 10 queries; 3 are used per scan.
        </p>
      </div>

      <div>
        <label className="label">Sending mode</label>
        <div className="mt-1.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {(
            [
              {
                v: "APPROVAL",
                t: "Review first",
                d: "Drafts wait in your queue until you approve each one.",
              },
              {
                v: "AUTOPILOT",
                t: "Full Auto",
                d: "Scans, drafts, and sends by itself inside your safety limits.",
              },
            ] as const
          ).map((opt) => {
            const active = f.approvalMode === opt.v;
            return (
              <button
                key={opt.v}
                type="button"
                onClick={() => set("approvalMode", opt.v)}
                className={`rounded-xl border px-3.5 py-3 text-left transition-all ${
                  active
                    ? "border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/30"
                    : "border-slate-200 bg-white hover:border-blue-300"
                }`}
              >
                <p className={`text-xs font-bold ${active ? "text-blue-700" : "text-slate-800"}`}>
                  {opt.t}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{opt.d}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-blue-100/80 pt-4">
        <button
          className="btn-primary text-xs"
          onClick={() => onSubmit(f)}
          disabled={busy || !valid}
        >
          {busy ? "Saving…" : submitLabel}
        </button>
        <button className="btn-secondary text-xs" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        {!valid ? (
          <span className="text-[11px] text-slate-500">
            Business name and offer are required — the AI works from these.
          </span>
        ) : null}
      </div>
    </div>
  );
}

function CampaignCard({ campaign }: { campaign: CampaignView }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const call = async (fn: () => Promise<Response>, fallback: string) => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fn();
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? fallback);
      return json;
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const patch = async (body: Record<string, unknown>, success: string) => {
    const json = await call(
      () =>
        fetch(`/api/campaigns/${campaign.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      "Update failed",
    );
    if (json) {
      setNote(success);
      router.refresh();
    }
  };

  const saveEdit = async (f: FormState) => {
    const json = await call(
      () =>
        fetch(`/api/campaigns/${campaign.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formToBody(f)),
        }),
      "Save failed",
    );
    if (json) {
      setEditing(false);
      setNote("Campaign updated — the AI uses the new info from the next scan.");
      router.refresh();
    }
  };

  const scanNow = async () => {
    const json = await call(
      () =>
        fetch("/api/discovery/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ campaignId: campaign.id }),
        }),
      "Scan failed",
    );
    if (json) {
      const s = json.summary ?? {};
      const bits = [
        `${s.candidatesFound ?? 0} found`,
        `${s.noEmailDropped ?? 0} without email dropped`,
        `${s.qualified ?? 0} qualified`,
        `${s.drafted ?? 0} drafted`,
      ];
      const perQuery = Array.isArray(s.queryStats) && s.queryStats.length
        ? ` Queries: ${s.queryStats.map((q: { query: string; raw: number; error?: string }) => `"${q.query}" → ${q.error ? `ERROR (${q.error})` : q.raw}`).join(", ")}.`
        : "";
      setNote(`Scan complete — ${bits.join(" · ")}.${perQuery}`);
      router.refresh();
    }
  };

  const remove = async () => {
    if (
      !window.confirm(
        `Permanently delete "${campaign.businessName}"?\n\nThis removes the campaign, all its prospects, their emails, and alerts — forever. This cannot be undone.`,
      )
    ) {
      return;
    }
    const json = await call(
      () => fetch(`/api/campaigns/${campaign.id}`, { method: "DELETE" }),
      "Delete failed",
    );
    if (json) {
      setNote(json.message ?? "Campaign deleted.");
      router.refresh();
    }
  };

  const paused = campaign.status === "PAUSED";
  const autopilot = campaign.approvalMode === "AUTOPILOT";
  const lastScan = campaign.lastDiscoveryAt
    ? new Date(campaign.lastDiscoveryAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
    : "never";

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900">
              {campaign.businessName}
            </h3>
            <Badge tone={campaign.status === "ACTIVE" ? "emerald" : campaign.status === "PAUSED" ? "amber" : "slate"}>
              {campaign.status}
            </Badge>
            <Badge tone={autopilot ? "indigo" : "amber"}>
              {autopilot ? "Full Auto" : "Review first"}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {[campaign.niche, campaign.location].filter(Boolean).join(" · ") || "No niche/location set"}
            {" · "}
            <span className="tabular-nums">{campaign.leadCount}</span> prospects
            {" · "}last scan {lastScan}
          </p>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
            {campaign.offerSummary}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            className="btn-secondary !px-2.5 !py-1 text-[11px]"
            onClick={scanNow}
            disabled={busy || paused}
            title={paused ? "Resume the campaign to scan" : "Run prospect discovery for this campaign now"}
          >
            <RefreshCw className="h-3 w-3" />
            {busy ? "Working…" : "Scan now"}
          </button>
          <button
            className="btn-secondary !px-2.5 !py-1 text-[11px]"
            onClick={() => setEditing((v) => !v)}
            disabled={busy}
          >
            {editing ? <ChevronUp className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
            {editing ? "Close" : "Edit"}
          </button>
          <button
            className="btn-secondary !px-2.5 !py-1 text-[11px]"
            onClick={() =>
              patch(
                { approvalMode: autopilot ? "APPROVAL" : "AUTOPILOT" },
                autopilot ? "Switched to Review-first." : "Full Auto on — it scans and sends by itself.",
              )
            }
            disabled={busy}
          >
            <Zap className="h-3 w-3" />
            {autopilot ? "Review first" : "Full Auto"}
          </button>
          <button
            className="btn-secondary !px-2.5 !py-1 text-[11px]"
            onClick={() =>
              patch(
                { status: paused ? "ACTIVE" : "PAUSED" },
                paused ? "Campaign resumed." : "Campaign paused — nothing sends until you resume.",
              )
            }
            disabled={busy}
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {paused ? "Resume" : "Pause"}
          </button>
          <button
            className="btn-danger !px-2.5 !py-1 text-[11px]"
            onClick={remove}
            disabled={busy}
            title="Delete this campaign and all its prospects"
          >
            <Trash2 className="h-3 w-3" />
            Delete
          </button>
        </div>
      </div>

      {note ? (
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
          {note}
        </p>
      ) : null}

      <ExpandablePanel open={editing}>
        <div className="mt-4 border-t border-blue-100/80 pt-4">
          <CampaignForm
            initial={formFromCampaign(campaign)}
            busy={busy}
            submitLabel="Save Campaign"
            onSubmit={saveEdit}
            onCancel={() => setEditing(false)}
          />
        </div>
      </ExpandablePanel>
    </div>
  );
}

export function CampaignsClient({ campaigns }: { campaigns: CampaignView[] }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const create = async (f: FormState) => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formToBody(f)),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Create failed");
      setCreating(false);
      setNote("Campaign created — hit “Scan now” on it to find your first prospects.");
      router.refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {campaigns.length} campaign{campaigns.length === 1 ? "" : "s"}
          {" · "}Full Auto campaigns take turns scanning each morning to keep search credit usage flat.
        </p>
        <button
          className="btn-primary text-xs"
          onClick={() => setCreating((v) => !v)}
          disabled={busy}
        >
          {creating ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {creating ? "Close" : "New Campaign"}
        </button>
      </div>

      {note ? (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
          {note}
        </p>
      ) : null}

      <ExpandablePanel open={creating}>
        <div className="card border-blue-200 p-5">
          <h3 className="mb-3 font-display text-sm font-bold text-slate-900">
            New campaign
          </h3>
          <CampaignForm
            initial={EMPTY_FORM}
            busy={busy}
            submitLabel="Create Campaign"
            onSubmit={create}
            onCancel={() => setCreating(false)}
          />
        </div>
      </ExpandablePanel>

      {campaigns.length === 0 ? (
        <div className="card px-5 py-8 text-center text-sm text-slate-600">
          No campaigns yet — create your first one and the AI starts hunting prospects.
        </div>
      ) : (
        campaigns.map((c) => <CampaignCard key={c.id} campaign={c} />)
      )}

      {campaigns.length > 0 ? (
        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
          <ChevronDown className="mt-0.5 h-3 w-3 shrink-0" />
          Pausing a campaign stops its sends and scans instantly; its prospects stay saved.
          Deleting removes the campaign and its prospects permanently.
        </p>
      ) : null}
    </div>
  );
}
