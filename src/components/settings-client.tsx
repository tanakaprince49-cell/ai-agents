"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Plus, X } from "lucide-react";
import { Badge } from "@/components/ui";
import { ExpandablePanel } from "@/components/motion-primitives";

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
      setNote("Mailbox connected");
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
    <div className="card p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Sending Mailboxes
          </h2>
          <p className="text-xs text-slate-500">Rotate outreach across verified inboxes</p>
        </div>
        <button className="btn-secondary text-xs" onClick={() => setShowAdd(!showAdd)}>
          {showAdd ? (
            <>
              <X className="h-3.5 w-3.5" />
              Cancel
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              Add Mailbox
            </>
          )}
        </button>
      </div>

      {note ? <p className="mb-3 text-xs font-medium text-blue-700">{note}</p> : null}

      <div className="space-y-2.5">
        {mailboxes.map((m) => (
          <div
            key={m.id}
            className="glass-tint flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold text-slate-900">{m.label}</p>
                <Badge tone={m.provider === "SANDBOX" ? "sky" : "emerald"}>{m.provider}</Badge>
                <Badge tone={m.status === "ACTIVE" ? "emerald" : "amber"}>{m.status}</Badge>
                {m.isPrimary ? <Badge tone="indigo">Primary</Badge> : null}
              </div>
              <p className="mt-1 truncate font-mono text-[11px] tabular-nums text-slate-500">
                {m.email} · {m.sentToday}/{m.dailyLimit} today · {m.sentTotal} sent ·{" "}
                {m.bounceCount} bounces
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                className="btn-secondary !px-2.5 !py-1 text-[11px]"
                onClick={() => action(m.id, "test")}
                disabled={busy}
              >
                Test
              </button>
              {m.status === "ACTIVE" ? (
                <button
                  className="btn-secondary !px-2.5 !py-1 text-[11px]"
                  onClick={() => action(m.id, "pause")}
                  disabled={busy}
                >
                  Pause
                </button>
              ) : (
                <button
                  className="btn-secondary !px-2.5 !py-1 text-[11px]"
                  onClick={() => action(m.id, "resume")}
                  disabled={busy}
                >
                  Resume
                </button>
              )}
              <button
                className="btn-danger !px-2.5 !py-1 text-[11px]"
                onClick={() => action(m.id, "delete")}
                disabled={busy}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>

      <ExpandablePanel open={showAdd}>
        <div className="glass-tint mt-4 space-y-4 rounded-xl p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Provider</label>
              <select
                className="input"
                value={provider}
                onChange={(e) => setProvider(e.target.value as typeof provider)}
              >
                <option value="SANDBOX">Sandbox (no real emails sent)</option>
                <option value="GMAIL_API">Gmail API (OAuth2)</option>
                <option value="SMTP">SMTP / IMAP</option>
              </select>
            </div>
            <div>
              <label className="label">Display label</label>
              <input
                className="input"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Outreach mailbox 2"
              />
            </div>
            <div>
              <label className="label">From email</label>
              <input
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@yourdomain.com"
              />
            </div>
            <div>
              <label className="label">Daily send cap</label>
              <input
                className="input font-mono tabular-nums"
                type="number"
                min={1}
                max={200}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(Number(e.target.value))}
              />
            </div>
          </div>

          {provider === "GMAIL_API" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Client ID</label>
                <input
                  className="input"
                  onChange={(e) => setConfig({ ...config, clientId: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Client secret</label>
                <input
                  className="input"
                  type="password"
                  onChange={(e) => setConfig({ ...config, clientSecret: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Refresh token</label>
                <input
                  className="input"
                  type="password"
                  onChange={(e) => setConfig({ ...config, refreshToken: e.target.value })}
                />
              </div>
              <p className="text-[11px] text-slate-500 sm:col-span-2">
                Blank fields use GMAIL_* environment variables. Credentials are AES-256-GCM
                encrypted.
              </p>
            </div>
          ) : null}

          {provider === "SMTP" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">SMTP host</label>
                <input
                  className="input"
                  onChange={(e) => setConfig({ ...config, smtpHost: e.target.value })}
                />
              </div>
              <div>
                <label className="label">SMTP port</label>
                <input
                  className="input"
                  onChange={(e) => setConfig({ ...config, smtpPort: e.target.value })}
                  placeholder="587"
                />
              </div>
              <div>
                <label className="label">SMTP user</label>
                <input
                  className="input"
                  onChange={(e) => setConfig({ ...config, smtpUser: e.target.value })}
                />
              </div>
              <div>
                <label className="label">SMTP password</label>
                <input
                  className="input"
                  type="password"
                  onChange={(e) => setConfig({ ...config, smtpPass: e.target.value })}
                />
              </div>
              <div>
                <label className="label">IMAP host (replies)</label>
                <input
                  className="input"
                  onChange={(e) => setConfig({ ...config, imapHost: e.target.value })}
                />
              </div>
              <div>
                <label className="label">IMAP password</label>
                <input
                  className="input"
                  type="password"
                  onChange={(e) => setConfig({ ...config, imapPass: e.target.value })}
                />
              </div>
              <p className="text-[11px] text-slate-500 sm:col-span-2">
                Blank fields fall back to SMTP_* and IMAP_* environment variables.
              </p>
            </div>
          ) : null}

          <button className="btn-primary text-xs" onClick={add} disabled={busy}>
            {busy ? "Saving…" : "Connect Mailbox"}
          </button>
        </div>
      </ExpandablePanel>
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
          telegram:
            telegramToken && telegramChat
              ? { botToken: telegramToken, chatId: telegramChat }
              : undefined,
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
      setNote("Channels saved — test delivery from Interested Buyers.");
      router.refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-6">
      <h2 className="mb-1 font-display text-base font-semibold text-slate-900">
        Instant Buyer Alert Channels
      </h2>
      <p className="mb-4 text-xs leading-relaxed text-slate-500">
        Triggered immediately whenever a prospect replies with positive interest. Leave any field
        empty to fall back to server environment variables.
      </p>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div>
          <label className="label">Alert email address</label>
          <input
            className="input"
            value={emailTo}
            onChange={(e) => setEmailTo(e.target.value)}
            placeholder="owner@yourbusiness.com"
          />
        </div>
        <div>
          <label className="label">Slack webhook URL</label>
          <input
            className="input"
            value={slack}
            onChange={(e) => setSlack(e.target.value)}
            placeholder="https://hooks.slack.com/…"
          />
        </div>
        <div>
          <label className="label">Discord webhook URL</label>
          <input
            className="input"
            value={discord}
            onChange={(e) => setDiscord(e.target.value)}
            placeholder="https://discord.com/api/webhooks/…"
          />
        </div>
        <div>
          <label className="label">Custom JSON webhook</label>
          <input
            className="input"
            value={generic}
            onChange={(e) => setGeneric(e.target.value)}
            placeholder="https://your-app.com/hook"
          />
        </div>
        <div>
          <label className="label">Telegram bot token</label>
          <input
            className="input"
            value={telegramToken}
            onChange={(e) => setTelegramToken(e.target.value)}
            placeholder="123456:ABC-DEF…"
          />
        </div>
        <div>
          <label className="label">Telegram chat ID</label>
          <input
            className="input"
            value={telegramChat}
            onChange={(e) => setTelegramChat(e.target.value)}
            placeholder="-1001234567890"
          />
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button className="btn-primary text-xs" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save Alert Channels"}
        </button>
        {note ? <span className="text-xs font-medium text-blue-700">{note}</span> : null}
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
        await fetch("/api/billing/webhook", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ demo: true }),
        });
        setNote("Starter plan activated — 500 verified prospects/month unlocked.");
        router.refresh();
        return;
      }
      setNote(json.message ?? "Stripe billing is not configured yet.");
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const isStarter = planTier === "STARTER_29";
  return (
    <div className={`card p-6 ${isStarter ? "border-blue-300" : ""}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-slate-900">Plan &amp; Quota</h2>
        <Badge tone={isStarter ? "indigo" : "slate"}>
          {isStarter ? "Starter · $29/mo" : "Free Trial"}
        </Badge>
      </div>
      <p className="font-mono text-xs tabular-nums text-slate-600">
        {used} / {quota} verified prospects used this month
      </p>

      {!isStarter ? (
        <div className="glass-tint mt-4 rounded-xl p-4">
          <div className="flex items-baseline justify-between">
            <p className="font-display text-sm font-bold text-slate-900">Starter Growth Plan</p>
            <span className="font-display text-base font-bold text-blue-600">$29/mo</span>
          </div>
          <ul className="mt-2.5 space-y-1.5 text-xs text-slate-700">
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-blue-600" />
              500 verified buyer prospects per month
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-blue-600" />
              Unlimited mailboxes &amp; instant alert channels
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-blue-600" />
              Full Autopilot outreach with safety caps
            </li>
          </ul>
          <button
            className="btn-primary mt-4 w-full text-xs"
            onClick={upgrade}
            disabled={busy}
          >
            {busy
              ? "Opening Checkout…"
              : stripeConfigured
                ? "Upgrade to Starter"
                : demoMode
                  ? "Activate Starter (Sandbox)"
                  : "Upgrade to Starter"}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <Check className="h-4 w-4" />
          Starter plan active — 500 prospects/month included
        </p>
      )}
      {note ? <p className="mt-3 text-xs font-medium text-blue-700">{note}</p> : null}
    </div>
  );
}
