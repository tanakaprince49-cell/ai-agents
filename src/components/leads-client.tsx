"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ChevronUp, PenLine, RefreshCw, Send, Trash2, X } from "lucide-react";
import { Badge, ScoreBar } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";
import {
  ExpandablePanel,
  StaggerContainer,
  StaggerItem,
} from "@/components/motion-primitives";
import type { LeadRow } from "@/lib/queries";
import { timeAgo, truncate } from "@/lib/utils";

const VERIFICATION_TONE: Record<string, "emerald" | "amber" | "rose" | "violet" | "slate"> = {
  VALID: "emerald",
  RISKY: "amber",
  INVALID: "rose",
  SUPPRESSED: "violet",
  PENDING: "slate",
};

const STATUS_TONE: Record<string, "slate" | "indigo" | "emerald" | "amber" | "rose" | "sky" | "violet"> = {
  DISCOVERED: "slate",
  QUALIFIED: "sky",
  VERIFIED: "emerald",
  QUEUED: "indigo",
  CONTACTED: "violet",
  REPLIED: "amber",
  HOT: "rose",
  SUPPRESSED: "slate",
  DISCARDED: "slate",
};

const MESSAGE_STATUS_LABEL: Record<string, string> = {
  PENDING_APPROVAL: "Awaiting approval",
  QUEUED: "Queued to send",
  SENT: "Delivered",
  FAILED: "Send failed",
  CANCELLED: "Cancelled",
  DRAFT: "Draft",
};

export function LeadsClient({
  leads,
  provider,
  campaignId,
}: {
  leads: LeadRow[];
  provider: string;
  campaignId: string | null;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ id: string; text: string; ok: boolean } | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [discoveryNote, setDiscoveryNote] = useState<string | null>(null);

  const act = async (leadId: string, action: "draft" | "approve" | "approve_send" | "discard" | "delete") => {
    setBusyId(leadId);
    setNotice(null);
    try {
      const res = await fetch(`/api/leads/${leadId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Action failed");
      const labels: Record<string, string> = {
        draft: "Personalized draft generated — expand below to review",
        approve: "Approved and added to send queue",
        approve_send: "Approved and delivered",
        discard: "Prospect archived",
      };
      setNotice({ id: leadId, text: labels[action], ok: true });
      if (action === "draft") setExpanded(leadId);
      router.refresh();
    } catch (err) {
      setNotice({ id: leadId, text: err instanceof Error ? err.message : String(err), ok: false });
    } finally {
      setBusyId(null);
    }
  };

  const runDiscovery = async () => {
    setDiscovering(true);
    setDiscoveryNote(null);
    try {
      const res = await fetch("/api/discovery/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(campaignId ? { campaignId } : {}),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Discovery failed");
      const s = json.summary;
      const parts = [
        `${s.provider}: ${s.candidatesFound} found`,
        `${s.qualified} qualified`,
        `${s.verified} verified`,
        `${s.drafted} drafted`,
      ];
      if ((s.duplicatesSkipped ?? 0) > 0) parts.push(`${s.duplicatesSkipped} already known`);
      if ((s.noEmailDropped ?? 0) > 0) parts.push(`${s.noEmailDropped} had no email`);
      if ((s.blockedAggregators ?? 0) > 0) parts.push(`${s.blockedAggregators} job-board results blocked`);
      if (s.quotaRemaining <= 0) parts.push("monthly quota reached");
      const detail = Array.isArray(s.notes) && s.notes.length ? ` — ${s.notes.join(" · ")}` : "";
      const perQuery = Array.isArray(s.queryStats) && s.queryStats.length
        ? ` | Queries: ${s.queryStats.map((q: { query: string; raw: number; error?: string }) => `"${q.query}" → ${q.error ? `ERROR (${q.error})` : `${q.raw} results`}`).join(", ")}`
        : "";
      setDiscoveryNote(parts.join(" · ") + detail + perQuery);
      router.refresh();
    } catch (err) {
      setDiscoveryNote(err instanceof Error ? err.message : String(err));
    } finally {
      setDiscovering(false);
    }
  };

  if (leads.length === 0) {
    return (
      <div className="card flex flex-col items-center px-6 py-16 text-center">
        <p className="font-display text-base font-semibold text-slate-900">
          No prospects in this view yet
        </p>
        <p className="mt-1.5 max-w-md text-sm text-slate-600">
          Run a live discovery scan to uncover businesses showing buying intent, verify their
          inboxes, and prepare personalized outreach.
        </p>
        <button className="btn-primary mt-5" onClick={runDiscovery} disabled={discovering}>
          <RefreshCw className={`h-4 w-4 ${discovering ? "animate-spin" : ""}`} />
          {discovering ? "Scanning for buyers…" : "Find High-Intent Prospects"}
        </button>
        {discoveryNote ? <p className="mt-3 text-xs text-slate-600">{discoveryNote}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-600">
          <span className="font-mono font-semibold tabular-nums text-slate-900">
            {leads.length}
          </span>{" "}
          prospect{leads.length === 1 ? "" : "s"} · Discovery source:{" "}
          <span className="font-medium text-slate-800">{provider}</span>
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {discoveryNote ? <span className="text-xs text-slate-600">{discoveryNote}</span> : null}
          <button className="btn-secondary text-xs" onClick={runDiscovery} disabled={discovering}>
            <RefreshCw className={`h-3.5 w-3.5 ${discovering ? "animate-spin" : ""}`} />
            {discovering ? "Scanning…" : "Scan for New Prospects"}
          </button>
        </div>
      </div>

      <StaggerContainer className="space-y-3">
        {leads.map((lead) => {
          const msg = lead.latestMessage;
          const isOpen = expanded === lead.id;
          return (
            <StaggerItem key={lead.id} className="card overflow-hidden hover:shadow-glass-hover">
              <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <p className="font-display text-sm font-semibold text-slate-900">
                      {lead.companyName}
                    </p>
                    <Badge tone={VERIFICATION_TONE[lead.verificationStatus] ?? "slate"}>
                      {lead.verificationStatus}
                    </Badge>
                    <Badge tone={STATUS_TONE[lead.status] ?? "slate"}>
                      {lead.status.replace(/_/g, " ")}
                    </Badge>
                  </div>

                  <p className="mt-1 truncate text-xs text-slate-500">
                    {lead.email ?? "No email found"} · {lead.domain ?? "No domain"} ·{" "}
                    {timeAgo(lead.createdAt)}
                  </p>

                  <p className="mt-2 text-xs leading-relaxed text-slate-700">
                    <span className="font-medium text-slate-500">Observed signal: </span>
                    {lead.buyingSignal ?? "—"}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-2.5">
                  <ScoreBar score={lead.fitScore} />
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {!msg ? (
                      <button
                        className="btn-secondary !px-3 !py-1.5 text-xs"
                        onClick={() => act(lead.id, "draft")}
                        disabled={busyId === lead.id}
                      >
                        <PenLine className="h-3.5 w-3.5" />
                        {busyId === lead.id ? "Drafting…" : "Generate Draft"}
                      </button>
                    ) : msg.status === "PENDING_APPROVAL" ? (
                      <>
                        <button
                          className="btn-secondary !px-3 !py-1.5 text-xs"
                          onClick={() => setExpanded(isOpen ? null : lead.id)}
                        >
                          {isOpen ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" />
                              Hide Draft
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" />
                              Review Draft
                            </>
                          )}
                        </button>
                        <button
                          className="btn-primary !px-3 !py-1.5 text-xs"
                          onClick={() => act(lead.id, "approve_send")}
                          disabled={busyId === lead.id}
                        >
                          <Send className="h-3.5 w-3.5" />
                          {busyId === lead.id ? "Sending…" : "Approve & Send"}
                        </button>
                      </>
                    ) : msg.status === "QUEUED" ? (
                      <Badge tone="indigo">{MESSAGE_STATUS_LABEL[msg.status]}</Badge>
                    ) : msg.status === "SENT" ? (
                      <button
                        type="button"
                        onClick={() => setExpanded(isOpen ? null : lead.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700"
                      >
                        <Check className="h-3 w-3" />
                        Sent {msg.sentAt ? timeAgo(msg.sentAt) : ""}
                      </button>
                    ) : msg.status === "FAILED" ? (
                      <Badge tone="rose" className="max-w-56 truncate">
                        {msg.error ?? "Failed"}
                      </Badge>
                    ) : (
                      <Badge tone="slate">
                        {MESSAGE_STATUS_LABEL[msg.status] ?? msg.status}
                      </Badge>
                    )}

                    <button
                      className="btn-danger !px-2.5 !py-1.5 text-xs"
                      onClick={() => act(lead.id, "discard")}
                      disabled={busyId === lead.id}
                      aria-label="Archive prospect"
                      title="Archive"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                    <button
                      className="btn-danger !px-2.5 !py-1.5 text-xs"
                      onClick={() => {
                        if (window.confirm(`Permanently delete ${lead.companyName}? This removes the lead, its emails, and its alerts — forever.`)) {
                          act(lead.id, "delete");
                        }
                      }}
                      disabled={busyId === lead.id}
                      aria-label="Delete prospect permanently"
                      title="Delete permanently"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {notice?.id === lead.id ? (
                <p
                  className={`border-t border-blue-100/80 px-5 py-2.5 text-xs font-medium ${
                    notice.ok ? "text-emerald-700" : "text-rose-600"
                  }`}
                >
                  {notice.text}
                </p>
              ) : null}

              <ExpandablePanel open={Boolean(msg && isOpen && msg.body)}>
                {msg && msg.body ? (
                  <div className="border-t border-blue-100/80 bg-blue-50/45 px-5 py-4">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-600">
                        Subject:{" "}
                        <span className="font-semibold text-slate-900">{msg.subject}</span> ·{" "}
                        <span className="font-mono tabular-nums">
                          {msg.body.split(/\s+/).length} words
                        </span>
                        {msg.status === "SENT" ? " · Delivered" : ""}
                      </p>
                      {msg.status !== "SENT" ? (
                        <CopyButton text={msg.body} label="Copy draft" />
                      ) : null}
                    </div>
                    <pre className="whitespace-pre-wrap rounded-xl border border-blue-100 bg-white/90 p-4 font-sans text-xs leading-relaxed text-slate-800">
                      {msg.body}
                    </pre>
                  </div>
                ) : null}
              </ExpandablePanel>

              <ExpandablePanel open={Boolean(isOpen && lead.rawContext)}>
                {lead.rawContext ? (
                  <div className="border-t border-blue-100/80 bg-white/50 px-5 py-3.5 text-xs text-slate-600">
                    <p className="mb-1 font-semibold text-slate-800">Captured context</p>
                    <p className="font-mono text-[11px] leading-relaxed text-slate-600">
                      {truncate(JSON.stringify(lead.rawContext, null, 1), 600)}
                    </p>
                  </div>
                ) : null}
              </ExpandablePanel>

              {lead.verificationStatus !== "VALID" && lead.verificationReason ? (
                <p className="border-t border-blue-100/80 px-5 py-2.5 text-[11px] text-slate-500">
                  {"Verification: "}
                  {lead.verificationReason}
                </p>
              ) : null}
            </StaggerItem>
          );
        })}
      </StaggerContainer>
    </div>
  );
}
