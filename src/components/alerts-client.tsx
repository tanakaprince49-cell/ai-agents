"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, Clock, X } from "lucide-react";
import { Badge } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";
import { StaggerContainer, StaggerItem } from "@/components/motion-primitives";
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
  const [testResults, setTestResults] = useState<
    { channel: string; ok: boolean; detail: string }[] | null
  >(null);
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-600">
          <span className="font-mono font-semibold tabular-nums text-slate-900">
            {open.length}
          </span>{" "}
          awaiting follow-up ·{" "}
          <span className="font-mono font-semibold tabular-nums text-slate-900">
            {closed.length}
          </span>{" "}
          handled
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {testResults ? (
            <span className="text-xs text-slate-600">
              {testResults.map((r) => `${r.ok ? "OK" : "Failed"}: ${r.channel}`).join(" · ")}
            </span>
          ) : null}
          <button className="btn-secondary text-xs" onClick={testChannels} disabled={testing}>
            <Bell className="h-3.5 w-3.5" />
            {testing ? "Testing channels…" : "Test Alert Channels"}
          </button>
        </div>
      </div>

      {[...open, ...closed].length === 0 ? (
        <div className="card px-6 py-16 text-center">
          <p className="font-display text-base font-semibold text-slate-900">
            No buyer replies yet
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            The moment a prospect replies with interest, you&apos;ll see the full conversation
            thread, the hook that landed, and a ready-to-send response here.
          </p>
        </div>
      ) : (
        <StaggerContainer className="space-y-4">
          {[...open, ...closed].map((alert) => (
            <StaggerItem
              key={alert.id}
              className={`card overflow-hidden ${
                alert.acknowledgedAt ? "opacity-75" : "border-blue-200"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-blue-100/80 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <p className="font-display text-base font-semibold text-slate-900">
                      {alert.lead.companyName}
                    </p>
                    <Badge tone="indigo">Positive Interest</Badge>
                    {alert.acknowledgedAt ? (
                      <Badge tone="slate">Handled</Badge>
                    ) : (
                      <Badge tone="amber">
                        <Clock className="h-3 w-3" />
                        Reply within {alert.urgencyMinutes} min
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {alert.lead.email ?? "No email"} · Fit{" "}
                    <span className="font-mono tabular-nums">{alert.lead.fitScore}/100</span> ·{" "}
                    Replied {timeAgo(alert.alertedAt)}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-700">
                    <span className="font-medium text-slate-500">Trigger that resonated: </span>
                    {alert.lead.buyingSignal ?? "—"}
                  </p>
                </div>

                {!alert.acknowledgedAt ? (
                  <button
                    className="btn-secondary text-xs"
                    onClick={() => ack(alert.id)}
                    disabled={busyId === alert.id}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {busyId === alert.id ? "Updating…" : "Mark as Handled"}
                  </button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-5 px-5 py-5 lg:grid-cols-2">
                <div>
                  <p className="mb-2.5 text-xs font-semibold text-slate-700">
                    Conversation Thread
                  </p>
                  <div className="space-y-2.5">
                    {alert.transcript.map((t, i) => (
                      <div
                        key={i}
                        className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
                          t.direction === "OUTBOUND"
                            ? "border-blue-100 bg-white/75 text-slate-600"
                            : "border-emerald-200 bg-emerald-50/75 text-slate-900"
                        }`}
                      >
                        <p className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-500">
                          <span>{t.direction === "OUTBOUND" ? "Your outreach" : "Buyer reply"}</span>
                          <span>{t.subject ?? ""}</span>
                        </p>
                        <p className="whitespace-pre-wrap font-sans">{t.body}</p>
                      </div>
                    ))}
                    {alert.transcript.length === 0 ? (
                      <p className="text-xs text-slate-500">No transcript stored.</p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <p className="mb-2.5 text-xs font-semibold text-slate-700">
                    Suggested Response
                  </p>
                  {alert.suggestedReply ? (
                    <div className="glass-tint rounded-xl p-4">
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
                        {alert.suggestedReply}
                      </p>
                      <div className="mt-3">
                        <CopyButton text={alert.suggestedReply} label="Copy Suggested Reply" />
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No suggested reply available.</p>
                  )}

                  <p className="mb-2 mt-5 text-xs font-semibold text-slate-700">Alert Delivery</p>
                  <div className="space-y-1.5">
                    {alert.channelResults.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        In-app alerts active. Connect Slack, Discord, Email, or Telegram in Settings.
                      </p>
                    ) : (
                      alert.channelResults.map((r, i) => (
                        <p key={i} className="flex items-center gap-1.5 text-xs">
                          {r.ok ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <X className="h-3.5 w-3.5 text-rose-600" />
                          )}
                          <span className="font-medium text-slate-700">{r.channel}</span>
                          <span className="text-slate-500">· {r.detail}</span>
                        </p>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      )}
    </div>
  );
}
