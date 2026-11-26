"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";
import { timeAgo } from "@/lib/utils";

export type AlertView = {
  id: string;
  intentCategory: string;
  summary: string;
  suggestedReply: string | null;
  transcript: { direction: string; subject?: string | null; body: string; at: string }[];
  urgencyMinutes: number;
  channelResults: { channel: string; ok: boolean; detail: string }[];
  alertedAt: string;
  acknowledgedAt: string | null;
  lead: {
    id: string;
    companyName: string;
    contactName: string | null;
    email: string | null;
    fitScore: number;
    buyingSignal: string | null;
    domain: string | null;
  };
};

export function AlertsClient({ alerts }: { alerts: AlertView[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<{ channel: string; ok: boolean; detail: string }[] | null>(null);
  const [testing, setTesting] = useState(false);

  const ack = async (id: string) => {
    setBusyId(id);
    try {
      await fetch(`/api/alerts/${id}/ack`, { method: "POST" });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const testChannels = async () => {
    setTesting(true);
    setTestResults(null);
    try {
      const res = await fetch("/api/alerts/test", { method: "POST" });
      const json = await res.json();
      if (json.ok) setTestResults(json.results);
    } finally {
      setTesting(false);
    }
  };

  const open = alerts.filter((a) => !a.acknowledgedAt);
  const closed = alerts.filter((a) => a.acknowledgedAt);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {open.length} open · {closed.length} handled
        </p>
        <div className="flex items-center gap-2">
          {testResults ? (
            <span className="text-xs text-slate-400">
              {testResults.map((r) => `${r.ok ? "✓" : "✕"} ${r.channel}`).join(" · ")}
            </span>
          ) : null}
          <button className="btn-secondary" onClick={testChannels} disabled={testing}>
            {testing ? "Testing…" : "🔔 Test alert channels"}
          </button>
        </div>
      </div>

      {[...open, ...closed].length === 0 ? (
        <div className="card px-6 py-14 text-center">
          <p className="text-base font-semibold text-slate-200">No replies yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            When a prospect replies with interest, you&apos;ll see the full thread, the exact buying trigger
            that hooked them, and a ready-to-send suggested reply here. In Demo Mode you can simulate one
            from the dashboard.
          </p>
        </div>
      ) : (
        [...open, ...closed].map((alert) => (
          <div
            key={alert.id}
            className={`card overflow-hidden ${alert.acknowledgedAt ? "opacity-70" : "border-rose-900/50"}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-100">🔥 {alert.lead.companyName}</p>
                  <Badge tone="rose">POSITIVE INTEREST</Badge>
                  {alert.acknowledgedAt ? (
                    <Badge tone="slate">Handled</Badge>
                  ) : (
                    <Badge tone="amber">⏱ Respond within {alert.urgencyMinutes} min</Badge>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {alert.lead.email ?? "no email"} · fit {alert.lead.fitScore}/100 · replied {timeAgo(alert.alertedAt)}
                </p>
                <p className="mt-1.5 text-xs text-slate-400">
                  <span className="text-slate-500">Hook that worked:</span> {alert.lead.buyingSignal ?? "—"}
                </p>
              </div>
              {!alert.acknowledgedAt ? (
                <button className="btn-secondary text-xs" onClick={() => ack(alert.id)} disabled={busyId === alert.id}>
                  {busyId === alert.id ? "…" : "Mark handled"}
                </button>
              ) : null}
            </div>

            <div className="grid gap-4 px-4 py-4 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Thread transcript</p>
                <div className="space-y-2">
                  {alert.transcript.map((t, i) => (
                    <div
                      key={i}
                      className={`rounded-lg border p-3 text-xs leading-relaxed ${
                        t.direction === "OUTBOUND"
                          ? "border-slate-800 bg-slate-950/50 text-slate-400"
                          : "border-emerald-900/50 bg-emerald-950/30 text-emerald-100"
                      }`}
                    >
                      <p className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wide opacity-70">
                        <span>{t.direction === "OUTBOUND" ? "You →" : "← Reply from prospect"}</span>
                        <span>{t.subject ?? ""}</span>
                      </p>
                      <p className="whitespace-pre-wrap font-sans">{t.body}</p>
                    </div>
                  ))}
                  {alert.transcript.length === 0 ? (
                    <p className="text-xs text-slate-500">(no transcript stored)</p>
                  ) : null}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  AI-suggested reply
                </p>
                {alert.suggestedReply ? (
                  <div className="rounded-lg border border-indigo-900/50 bg-indigo-950/30 p-3">
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-indigo-100">{alert.suggestedReply}</p>
                    <div className="mt-2.5">
                      <CopyButton text={alert.suggestedReply} label="Copy suggested reply" />
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No suggestion stored.</p>
                )}

                <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Alert delivery
                </p>
                <div className="space-y-1">
                  {alert.channelResults.length === 0 ? (
                    <p className="text-xs text-slate-500">In-app only (configure webhooks in Settings).</p>
                  ) : (
                    alert.channelResults.map((r, i) => (
                      <p key={i} className="text-xs">
                        <span className={r.ok ? "text-emerald-400" : "text-rose-400"}>{r.ok ? "✓" : "✕"}</span>{" "}
                        <span className="text-slate-400">{r.channel}</span>{" "}
                        <span className="text-slate-600">{r.detail}</span>
                      </p>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
