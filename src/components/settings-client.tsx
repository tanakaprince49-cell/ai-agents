"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui";

type MailboxView = {
  id: string;
  provider: string;
  label: string;
  email: string;
  dailyLimit: number;
  sentToday: number;
  sentTotal: number;
  bounceCount: number;
  status: string;
  isPrimary: boolean;
};

type Channels = {
  email?: { to: string };
  telegram?: { botToken: string; chatId: string };
  slack?: { webhookUrl: string };
  discord?: { webhookUrl: string };
  webhook?: { url: string };
};

export function MailboxManager({ mailboxes }: { mailboxes: MailboxView[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [provider, setProvider] = useState<"SANDBOX" | "GMAIL_API" | "SMTP">("SANDBOX");
  const [label, setLabel] = useState("");
  const [email, setEmail] = useState("");
  const [dailyLimit, setDailyLimit] = useState(35);
  const [config, setConfig] = useState<Record<string, string>>({});

  const call = async (url: string, body: unknown) => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Failed");
      if (json.test) return json.test.message as string;
      if (json.message) return json.message as string;
      return "Done";
    } catch (err) {
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const action = async (id: string, act: string) => {
    try {
      const msg = await call(`/api/settings/mailboxes/${id}/action`, { action: act });
      setNote(msg);
      router.refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    }
  };

  const add = async () => {
    try {
      await call("/api/settings/mailboxes", { provider, label, email, dailyLimit, config });
      setNote("Mailbox added");
      setShowAdd(false);
      setConfig({});
      setLabel("");
      setEmail("");
      router.refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-200">Sending mailboxes</h2>
        <button className="btn-secondary text-xs" onClick={() => setShowAdd(!showAdd)}>
          {showAdd ? "Cancel" : "+ Add mailbox"}
        </button>
      </div>

      {note ? <p className="mb-3 text-xs text-indigo-300">{note}</p> : null}

      <div className="space-y-2">
        {mailboxes.map((m) => (
          <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-slate-200">{m.label}</p>
                <Badge tone={m.provider === "SANDBOX" ? "sky" : "emerald"}>{m.provider}</Badge>
                <Badge tone={m.status === "ACTIVE" ? "emerald" : "amber"}>{m.status}</Badge>
                {m.isPrimary ? <Badge tone="indigo">primary</Badge> : null}
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {m.email} · {m.sentToday}/{m.dailyLimit} today · {m.sentTotal} sent · {m.bounceCount} bounces
              </p>
            </div>
            <div className="flex gap-1.5">
              <button className="btn-secondary !px-2 !py-1 text-[11px]" onClick={() => action(m.id, "test")} disabled={busy}>
                Test
              </button>
              {m.status === "ACTIVE" ? (
                <button className="btn-secondary !px-2 !py-1 text-[11px]" onClick={() => action(m.id, "pause")} disabled={busy}>
                  Pause
                </button>
              ) : (
                <button className="btn-secondary !px-2 !py-1 text-[11px]" onClick={() => action(m.id, "resume")} disabled={busy}>
                  Resume
                </button>
              )}
              <button className="btn-danger !px-2 !py-1 text-[11px]" onClick={() => action(m.id, "delete")} disabled={busy}>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {showAdd ? (
        <div className="mt-4 space-y-3 rounded-lg border border-slate-800 bg-slate-950/50 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Provider</label>
              <select className="input" value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)}>
                <option value="SANDBOX">Sandbox (no real emails)</option>
                <option value="GMAIL_API">Gmail API (OAuth2)</option>
                <option value="SMTP">SMTP / IMAP</option>
              </select>
            </div>
            <div>
              <label className="label">Label</label>
              <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Outreach mailbox 2" />
            </div>
            <div>
              <label className="label">From email</label>
              <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@yourdomain.com" />
            </div>
            <div>
              <label className="label">Daily send cap</label>
              <input className="input" type="number" min={1} max={200} value={dailyLimit} onChange={(e) => setDailyLimit(Number(e.target.value))} />
            </div>
          </div>

          {provider === "GMAIL_API" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label">Client ID</label><input className="input" onChange={(e) => setConfig({ ...config, clientId: e.target.value })} /></div>
              <div><label className="label">Client secret</label><input className="input" type="password" onChange={(e) => setConfig({ ...config, clientSecret: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="label">Refresh token</label><input className="input" type="password" onChange={(e) => setConfig({ ...config, refreshToken: e.target.value })} /></div>
              <p className="text-[11px] text-slate-500 sm:col-span-2">Empty fields fall back to GMAIL_* environment variables. Secrets are AES-256-GCM encrypted in the database.</p>
            </div>
          ) : null}

          {provider === "SMTP" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label">SMTP host</label><input className="input" onChange={(e) => setConfig({ ...config, smtpHost: e.target.value })} /></div>
              <div><label className="label">SMTP port</label><input className="input" onChange={(e) => setConfig({ ...config, smtpPort: e.target.value })} placeholder="587" /></div>
              <div><label className="label">SMTP user</label><input className="input" onChange={(e) => setConfig({ ...config, smtpUser: e.target.value })} /></div>
              <div><label className="label">SMTP password</label><input className="input" type="password" onChange={(e) => setConfig({ ...config, smtpPass: e.target.value })} /></div>
              <div><label className="label">IMAP host (replies)</label><input className="input" onChange={(e) => setConfig({ ...config, imapHost: e.target.value })} /></div>
              <div><label className="label">IMAP password</label><input className="input" type="password" onChange={(e) => setConfig({ ...config, imapPass: e.target.value })} /></div>
              <p className="text-[11px] text-slate-500 sm:col-span-2">Empty fields fall back to SMTP_*/IMAP_* environment variables.</p>
            </div>
          ) : null}

          <button className="btn-primary text-xs" onClick={add} disabled={busy}>
            {busy ? "Saving…" : "Add mailbox"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function AlertChannelsForm({ channels }: { channels: Channels }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [emailTo, setEmailTo] = useState(channels.email?.to ?? "");
  const [telegramToken, setTelegramToken] = useState(channels.telegram?.botToken ?? "");
  const [telegramChat, setTelegramChat] = useState(channels.telegram?.chatId ?? "");
  const [slack, setSlack] = useState(channels.slack?.webhookUrl ?? "");
  const [discord, setDiscord] = useState(channels.discord?.webhookUrl ?? "");
  const [generic, setGeneric] = useState(channels.webhook?.url ?? "");

  const save = async () => {
    setBusy(true);
    setNote(null);
    try {
      const body = {
        alertChannels: {
          email: emailTo ? { to: emailTo } : undefined,
          telegram: telegramToken && telegramChat ? { botToken: telegramToken, chatId: telegramChat } : undefined,
          slack: slack ? { webhookUrl: slack } : undefined,
          discord: discord ? { webhookUrl: discord } : undefined,
          webhook: generic ? { url: generic } : undefined,
        },
      };
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Failed");
      setNote("Saved ✓ — use the Test button on the Alerts page to verify delivery.");
      router.refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-5">
      <h2 className="mb-1 text-sm font-semibold text-slate-200">Instant owner alert channels</h2>
      <p className="mb-4 text-xs text-slate-500">
        Fired the moment a reply is classified as POSITIVE_INTEREST. Leave a field empty to use the
        corresponding env var. In-app Hot Leads alerts are always on.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Email alerts to</label>
          <input className="input" value={emailTo} onChange={(e) => setEmailTo(e.target.value)} placeholder="owner@yourbusiness.com" />
        </div>
        <div>
          <label className="label">Slack webhook</label>
          <input className="input" value={slack} onChange={(e) => setSlack(e.target.value)} placeholder="https://hooks.slack.com/…" />
        </div>
        <div>
          <label className="label">Discord webhook</label>
          <input className="input" value={discord} onChange={(e) => setDiscord(e.target.value)} placeholder="https://discord.com/api/webhooks/…" />
        </div>
        <div>
          <label className="label">Generic JSON webhook</label>
          <input className="input" value={generic} onChange={(e) => setGeneric(e.target.value)} placeholder="https://your-app.com/hook" />
        </div>
        <div>
          <label className="label">Telegram bot token</label>
          <input className="input" value={telegramToken} onChange={(e) => setTelegramToken(e.target.value)} placeholder="123456:ABC-DEF…" />
        </div>
        <div>
          <label className="label">Telegram chat ID</label>
          <input className="input" value={telegramChat} onChange={(e) => setTelegramChat(e.target.value)} placeholder="-1001234567890" />
        </div>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button className="btn-primary text-xs" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save channels"}
        </button>
        {note ? <span className="text-xs text-indigo-300">{note}</span> : null}
      </div>
    </div>
  );
}

export function PlanCard({
  planTier,
  quota,
  used,
  stripeConfigured,
  demoMode,
}: {
  planTier: string;
  quota: number;
  used: number;
  stripeConfigured: boolean;
  demoMode: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const upgrade = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/billing/checkout", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Checkout failed");
      if (json.mode === "stripe" && json.url) {
        window.location.href = json.url;
        return;
      }
      if (json.mode === "placeholder" && json.url) {
        // Demo Mode: simulate the webhook locally
        await fetch("/api/billing/webhook", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ demo: true }),
        });
        setNote("Demo upgrade complete — STARTER_29 active with 500 leads/month.");
        router.refresh();
        return;
      }
      setNote(json.message ?? "Stripe not configured.");
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const isStarter = planTier === "STARTER_29";
  return (
    <div className={`card p-5 ${isStarter ? "border-indigo-800/60" : ""}`}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-200">Plan &amp; billing</h2>
        <Badge tone={isStarter ? "indigo" : "slate"}>{isStarter ? "STARTER $29/mo" : "FREE TRIAL"}</Badge>
      </div>
      <p className="text-xs text-slate-500">
        {used}/{quota} leads used this month · {isStarter ? "500" : "50"} leads/month included
      </p>
      {!isStarter ? (
        <div className="mt-4 rounded-lg border border-indigo-800/50 bg-indigo-950/30 p-4">
          <p className="text-sm font-semibold text-indigo-200">Starter — $29/month</p>
          <ul className="mt-2 space-y-1 text-xs text-slate-400">
            <li>• 500 qualified leads / month</li>
            <li>• Unlimited mailboxes &amp; alert channels</li>
            <li>• Autopilot sending mode</li>
          </ul>
          <button className="btn-primary mt-3 w-full text-xs" onClick={upgrade} disabled={busy}>
            {busy ? "Opening checkout…" : stripeConfigured ? "Upgrade with Stripe" : demoMode ? "Upgrade (simulated in Demo Mode)" : "Upgrade"}
          </button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-emerald-400">✓ Starter plan active</p>
      )}
      {note ? <p className="mt-3 text-xs text-indigo-300">{note}</p> : null}
      <p className="mt-3 text-[10px] text-slate-600">
        Billing endpoints: <code>/api/billing/checkout</code> · <code>/api/billing/webhook</code> (signature-verified when STRIPE_WEBHOOK_SECRET is set)
      </p>
    </div>
  );
}
