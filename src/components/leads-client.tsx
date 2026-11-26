"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, ScoreBar } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";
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
  PENDING_APPROVAL: "Awaiting your approval",
  QUEUED: "Queued for sending",
  SENT: "Sent ✓",
  FAILED: "Send failed",
  CANCELLED: "Cancelled",
  DRAFT: "Draft",
};

export function LeadsClient({
  leads,
  demoMode,
  provider,
}: {
  leads: LeadRow[];
  demoMode: boolean;
  provider: string;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ id: string; text: string; ok: boolean } | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [discoveryNote, setDiscoveryNote] = useState<string | null>(null);

  const act = async (leadId: string, action: "draft" | "approve" | "approve_send" | "discard") => {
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
        draft: "AI draft created — review below",
        approve: "Approved & queued for sending",
        approve_send: "Approved and sent ✓",
        discard: "Lead discarded",
      };
      setNotice({ id: leadId, text: labels[action], ok: true });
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
      const res = await fetch("/api/discovery/run", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Discovery failed");
      const s = json.summary;
      setDiscoveryNote(
        `${s.provider}: ${s.candidatesFound} found → ${s.qualified} qualified → ${s.verified} verified → ${s.drafted} drafted${s.quotaRemaining <= 0 ? " · quota reached" : ""}`,
      );
      router.refresh();
    } catch (err) {
      setDiscoveryNote(err instanceof Error ? err.message : String(err));
    } finally {
      setDiscovering(false);
    }
  };

  if (leads.length === 0) {
    return (
      <div className="card flex flex-col items-center px-6 py-14 text-center">
        <p className="text-base font-semibold text-slate-200">No leads in this view</p>
        <p className="mt-1 max-w-md text-sm text-slate-500">
          Run discovery to find businesses showing live buying signals — the AI scrapes, scores and verifies them automatically.
        </p>
        <button className="btn-primary mt-4" onClick={runDiscovery} disabled={discovering}>
          {discovering ? "Discovering…" : "Run Discovery Now"}
        </button>
        {discoveryNote ? <p className="mt-3 text-xs text-slate-400">{discoveryNote}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {leads.length} lead(s) · discovery provider: <span className="text-slate-300">{provider}</span>
        </p>
        <div className="flex items-center gap-2">
          {discoveryNote ? <span className="text-xs text-slate-400">{discoveryNote}</span> : null}
          <button className="btn-secondary" onClick={runDiscovery} disabled={discovering}>
            {discovering ? "Discovering…" : "⟳ Run Discovery Now"}
          </button>
        </div>
      </div>

      {leads.map((lead) => {
        const msg = lead.latestMessage;
        const isOpen = expanded === lead.id;
        return (
          <div key={lead.id} className="card overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-100">{lead.companyName}</p>
                  <Badge tone={VERIFICATION_TONE[lead.verificationStatus] ?? "slate"}>
                    {lead.verificationStatus}
                  </Badge>
                  <Badge tone={STATUS_TONE[lead.status] ?? "slate"}>{lead.status.replace(/_/g, " ")}</Badge>
                </div>
                <p className="mt-1 truncate text-xs text-slate-500">
                  {lead.email ?? "no email found"} · {lead.domain ?? "no domain"} · {timeAgo(lead.createdAt)}
                </p>
                <p className="mt-1.5 text-xs text-slate-400">
                  <span className="text-slate-500">Trigger:</span> {lead.buyingSignal ?? "—"}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <ScoreBar score={lead.fitScore} />
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {!msg ? (
                    <button className="btn-secondary !px-2.5 !py-1.5 text-xs" onClick={() => act(lead.id, "draft")} disabled={busyId === lead.id}>
                      {busyId === lead.id ? "…" : "✍️ Draft email"}
                    </button>
                  ) : msg.status === "PENDING_APPROVAL" ? (
                    <>
                      <button className="btn-secondary !px-2.5 !py-1.5 text-xs" onClick={() => setExpanded(isOpen ? null : lead.id)}>
                        {isOpen ? "Hide draft" : "Review draft"}
                      </button>
                      <button className="btn-success !px-2.5 !py-1.5 text-xs" onClick={() => act(lead.id, "approve_send")} disabled={busyId === lead.id}>
                        {busyId === lead.id ? "…" : "Approve & send"}
                      </button>
                    </>
                  ) : msg.status === "QUEUED" ? (
                    <Badge tone="indigo">{MESSAGE_STATUS_LABEL[msg.status]}</Badge>
                  ) : msg.status === "SENT" ? (
                    <Badge tone="emerald">Sent {msg.sentAt ? timeAgo(msg.sentAt) : ""}</Badge>
                  ) : msg.status === "FAILED" ? (
                    <Badge tone="rose" className="max-w-56 truncate">{msg.error ?? "Failed"}</Badge>
                  ) : (
                    <Badge tone="slate">{MESSAGE_STATUS_LABEL[msg.status] ?? msg.status}</Badge>
                  )}
                  <button className="btn-danger !px-2 !py-1.5 text-xs" onClick={() => act(lead.id, "discard")} disabled={busyId === lead.id}>
                    ✕
                  </button>
                </div>
              </div>
            </div>

            {notice?.id === lead.id ? (
              <p className={`border-t border-slate-800 px-4 py-2 text-xs ${notice.ok ? "text-emerald-400" : "text-rose-400"}`}>
                {notice.text}
              </p>
            ) : null}

            {msg && isOpen && msg.body ? (
              <div className="border-t border-slate-800 bg-slate-950/60 px-4 py-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs text-slate-400">
                    Subject: <span className="text-slate-200">{msg.subject}</span> ·{" "}
                    {msg.body.split(/\s+/).length} words
                    {msg.status === "SENT" ? " · SENT (read-only)" : ""}
                  </p>
                  {msg.status !== "SENT" ? <CopyButton text={msg.body} label="Copy draft" /> : null}
                </div>
                <pre className="whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-900/80 p-3 font-sans text-xs leading-relaxed text-slate-300">
                  {msg.body}
                </pre>
              </div>
            ) : null}

            {isOpen && lead.rawContext ? (
              <div className="border-t border-slate-800 bg-slate-950/60 px-4 py-3 text-xs text-slate-500">
                <p className="mb-1 font-medium text-slate-400">Scraped evidence</p>
                <p>{truncate(JSON.stringify(lead.rawContext, null, 1), 600)}</p>
              </div>
            ) : null}

            {lead.verificationStatus !== "VALID" && lead.verificationReason ? (
              <p className="border-t border-slate-800 px-4 py-2 text-[11px] text-slate-500">
                {lead.verificationStatus === "RISKY" && demoMode ? "⚠ " : "ⓘ "}
                {lead.verificationReason}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
