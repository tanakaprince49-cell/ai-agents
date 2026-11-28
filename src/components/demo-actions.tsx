"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send, MessageSquarePlus } from "lucide-react";

export function SimulateReplyButton({ className = "btn-secondary" }: { className?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/replies/simulate", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Simulation failed");
      router.push(`/alerts?highlight=${json.alertId ?? ""}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {error ? <span className="text-xs text-rose-600">{error}</span> : null}
      <button className={className} onClick={run} disabled={loading}>
        <MessageSquarePlus className="h-4 w-4" />
        {loading ? "Simulating reply…" : "Simulate Buyer Reply"}
      </button>
    </div>
  );
}

export function ProcessQueueButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const run = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch("/api/outreach/process", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Failed");
      const s = json.summary;
      const parts: string[] = [];
      if (s.sent > 0) parts.push(`${s.sent} sent`);
      if (s.skipped > 0) parts.push(`${s.skipped} skipped`);
      if (s.failed > 0) parts.push(`${s.failed} failed`);
      setMessage(parts.length ? parts.join(" · ") : "Queue clear — all scheduled outreach delivered");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center gap-2.5">
      {message ? <span className="text-xs text-slate-600">{message}</span> : null}
      <button className="btn-primary" onClick={run} disabled={loading}>
        <Send className="h-4 w-4" />
        {loading ? "Sending queue…" : "Send Queued Outreach"}
      </button>
    </div>
  );
}
