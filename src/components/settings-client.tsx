"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Camera, Check, Plus, X } from "lucide-react";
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

export function MailboxManager({
  mailboxes,
  googleConfigured,
  maxDailyLimit,
}: {
  mailboxes: MailboxView[];
  googleConfigured: boolean;
  maxDailyLimit: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [showSmtp, setShowSmtp] = useState(false);
  const [label, setLabel] = useState("");
  const [email, setEmail] = useState("");
  const [dailyLimit, setDailyLimit] = useState(3);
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

  const addSmtp = async () => {
    try {
      const msg = await call("/api/settings/mailboxes", { provider: "SMTP", label, email, dailyLimit, config });
      setNote(msg);
      setShowSmtp(false);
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
      <div className="mb-4">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Sending Mailbox
        </h2>
        <p className="text-xs text-slate-500">
          Outreach goes out from your own Gmail — replies land back in your inbox and gdeck
          alerts you instantly.
        </p>
      </div>

      {note ? <p className="mb-3 text-xs font-medium text-blue-700">{note}</p> : null}

      {/* Primary path: one-click Gmail connect */}
      <div className="glass-tint mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">Connect your Gmail</p>
          <p className="mt-0.5 text-xs text-slate-600">
            One click — gdeck sends outreach and watches for replies from this inbox.
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
            If Google shows an &ldquo;app not verified&rdquo; notice, click{" "}
            <span className="font-semibold text-slate-600">Advanced</span> →{" "}
            <span className="font-semibold text-slate-600">Go to gdeck</span> — verification
            is in progress with Google.
          </p>
        </div>
        {googleConfigured ? (
          <a href="/api/mailboxes/gmail/start" className="btn-primary text-xs">
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#fff" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" opacity="0.9" />
            </svg>
            Connect Gmail
          </a>
        ) : (
          <span className="text-[11px] text-slate-500">
            Set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET first
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        {mailboxes.map((m) => (
          <div
            key={m.id}
            className="glass-tint flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold text-slate-900">{m.label}</p>
                <Badge tone="emerald">{m.provider === "GMAIL_API" ? "Gmail" : m.provider}</Badge>
                <Badge tone={m.status === "ACTIVE" ? "emerald" : m.status === "ERROR" ? "rose" : "amber"}>
                  {m.status === "ERROR" ? "Connection expired" : m.status}
                </Badge>
                {m.isPrimary ? <Badge tone="indigo">Primary</Badge> : null}
              </div>
              <p className="mt-1 truncate font-mono text-[11px] tabular-nums text-slate-500">
                {m.email} · {m.sentToday}/{m.dailyLimit} today · {m.sentTotal} sent ·{" "}
                {m.bounceCount} bounces
              </p>
              {m.status === "ERROR" ? (
                <p className="mt-1.5 text-[11px] font-medium leading-relaxed text-rose-600">
                  Google expired this connection (test-mode connections refresh every 7 days).
                  Reconnect to resume sending and reply detection — queued emails will go out
                  automatically afterwards.
                </p>
              ) : null}
            </div>
            <div className="flex gap-1.5">
              {m.status === "ERROR" && m.provider === "GMAIL_API" ? (
                <a href="/api/mailboxes/gmail/start" className="btn-primary !px-2.5 !py-1 text-[11px]">
                  Reconnect
                </a>
              ) : null}
              <button
                className="btn-secondary !px-2.5 !py-1 text-[11px]"
                onClick={() => action(m.id, "test")}
                disabled={busy}
              >
                Test
              </button>
              {m.status === "ERROR" ? null : m.status === "ACTIVE" ? (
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

      {/* Advanced: SMTP/IMAP */}
      <div className="mt-4 border-t border-blue-100/80 pt-4">
        <button
          className="btn-secondary text-xs"
          onClick={() => setShowSmtp(!showSmtp)}
        >
          {showSmtp ? (
            <>
              <X className="h-3.5 w-3.5" />
              Hide SMTP setup
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              Advanced: connect SMTP / IMAP instead
            </>
          )}
        </button>
      </div>

      <ExpandablePanel open={showSmtp}>
        <div className="glass-tint mt-4 space-y-4 rounded-xl p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                max={maxDailyLimit}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              Blank fields fall back to SMTP_* and IMAP_* environment variables. Credentials
              are AES-256-GCM encrypted at rest.
            </p>
          </div>

          <button className="btn-primary text-xs" onClick={addSmtp} disabled={busy}>
            {busy ? "Saving…" : "Connect SMTP Mailbox"}
          </button>
        </div>
      </ExpandablePanel>
    </div>
  );
}

export function ProfileCard({
  profile,
  ownerEmail,
}: {
  profile: { name?: string; email?: string; image?: string; role?: string; industry?: string };
  ownerEmail?: string;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(profile.name ?? "");
  const [email, setEmail] = useState(profile.email ?? ownerEmail ?? "");
  const [image, setImage] = useState(profile.image ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Resize any photo to a 256px square JPEG data URL — small enough to store. */
  const onPickPhoto = (file: File) => {
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const min = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - min) / 2, (img.height - min) / 2, min, min, 0, 0, size, size);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        if (dataUrl.length > 700_000) {
          setError("That photo is still too large — try a smaller one.");
          return;
        }
        setImage(dataUrl);
      };
      img.onerror = () => setError("Could not read that image file.");
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const save = async () => {
    setBusy(true);
    setNote(null);
    setError(null);
    try {
      const res = await fetch("/api/settings/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, image }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Save failed");
      setNote("Profile saved");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-6">
      <h2 className="mb-1.5 font-display text-base font-semibold text-slate-900">Your Profile</h2>
      <p className="mb-5 text-xs text-slate-500">
        Shown across your workspace. Sign-in always uses your Google account.
      </p>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex flex-col items-center gap-2.5">
          {image ? (
            <img
              src={image}
              alt="Profile photo"
              className="h-20 w-20 rounded-2xl border border-blue-100 object-cover shadow-glass"
            />
          ) : (
            <span className="flex h-20 w-20 items-center justify-center rounded-2xl border border-blue-100 bg-white font-display text-3xl font-bold text-blue-600 shadow-glass">
              {(name || email || "g").charAt(0).toUpperCase()}
            </span>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onPickPhoto(f);
              e.target.value = "";
            }}
          />
          <button
            className="btn-secondary !px-2.5 !py-1 text-[11px]"
            onClick={() => fileRef.current?.click()}
          >
            <Camera className="h-3.5 w-3.5" />
            {image ? "Change photo" : "Upload photo"}
          </button>
        </div>

        <div className="grid grid-cols-1 min-w-0 flex-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Display name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tanaka"
            />
          </div>
          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@yourbusiness.com"
            />
          </div>
          {profile.role || profile.industry ? (
            <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
              {profile.role ? <Badge tone="indigo">{profile.role}</Badge> : null}
              {profile.industry ? <Badge tone="sky">{profile.industry}</Badge> : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-blue-100/80 pt-4">
        <button className="btn-primary text-xs" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save Profile"}
        </button>
        {note ? <span className="text-xs font-medium text-emerald-700">{note}</span> : null}
        {error ? <span className="text-xs font-medium text-rose-600">{error}</span> : null}
      </div>
    </div>
  );
}

/** Permanently delete the account and erase all workspace data. */
export function DangerZone() {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const erase = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/delete", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Delete failed");
      window.location.href = "/login";
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <div className="card border-rose-200/80 p-6">
      <h2 className="mb-1.5 font-display text-base font-semibold text-rose-700">Danger Zone</h2>
      <p className="max-w-lg text-xs leading-relaxed text-slate-600">
        Permanently delete your account and erase every campaign, prospect, message, and
        connected mailbox. You can sign in again anytime to start completely fresh — this
        cannot be undone.
      </p>
      {error ? <p className="mt-2 text-xs font-medium text-rose-600">{error}</p> : null}
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        {!confirming ? (
          <button className="btn-danger text-xs" onClick={() => setConfirming(true)}>
            Delete account…
          </button>
        ) : (
          <>
            <button className="btn-danger text-xs" onClick={erase} disabled={busy}>
              {busy ? "Erasing everything…" : "Yes, permanently erase everything"}
            </button>
            <button
              className="btn-secondary text-xs"
              onClick={() => setConfirming(false)}
              disabled={busy}
            >
              Cancel
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function AlertChannelsForm({ channels }: { channels: Channels }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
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
      setNote("Channels saved — hit Send Test Alert to verify real delivery.");
      router.refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    setNote(null);
    try {
      const res = await fetch("/api/alerts/test", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Test failed");
      const results = (json.results ?? []) as { channel: string; ok: boolean; detail: string }[];
      setNote(
        results
          .map((r) => `${r.ok ? "✓" : "✗"} ${r.channel}: ${r.detail}`)
          .join("   ·   "),
      );
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="card p-6">
      <h2 className="mb-1 font-display text-base font-semibold text-slate-900">
        Instant Buyer Alert Channels
      </h2>
      <p className="mb-4 text-xs leading-relaxed text-slate-500">
        Triggered immediately whenever a prospect replies with positive interest. Alert emails are
        delivered through your connected mailbox when no SMTP server is configured.
      </p>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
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
        <button className="btn-primary text-xs" onClick={save} disabled={busy || testing}>
          {busy ? "Saving…" : "Save Alert Channels"}
        </button>
        <button className="btn-secondary text-xs" onClick={sendTest} disabled={busy || testing}>
          {testing ? "Sending…" : "Send Test Alert"}
        </button>
      </div>
      {note ? (
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
          {note}
        </p>
      ) : null}
    </div>
  );
}

export function SchedulingCard({ schedulingLink }: { schedulingLink?: string }) {
  const router = useRouter();
  const [link, setLink] = useState(schedulingLink ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schedulingLink: link.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Failed");
      setNote(link.trim() ? "Scheduling link saved." : "Scheduling link cleared.");
      router.refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-6">
      <h2 className="mb-1 font-display text-base font-semibold text-slate-900">Scheduling Link</h2>
      <p className="mb-4 text-xs leading-relaxed text-slate-500">
        When a prospect replies with interest, the AI includes this link in its suggested reply
        and in your alert email, so hot leads can book you instantly.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="input max-w-md flex-1"
          type="url"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://calendly.com/your-name/15min"
        />
        <button className="btn-primary text-xs" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save Link"}
        </button>
        {note ? <span className="text-xs font-medium text-blue-700">{note}</span> : null}
      </div>
    </div>
  );
}

export function CompetitorsCard({ competitors }: { competitors: string[] }) {
  const router = useRouter();
  const [items, setItems] = useState<string[]>(competitors ?? []);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const save = async (next: string[], successNote: string) => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ competitors: next }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Failed");
      setItems(next);
      setNote(successNote);
      router.refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    const name = draft.trim().slice(0, 80);
    if (!name || busy) return;
    if (items.some((c) => c.toLowerCase() === name.toLowerCase())) {
      setDraft("");
      return;
    }
    if (items.length >= 10) {
      setNote("Track up to 10 competitors.");
      return;
    }
    setDraft("");
    void save([...items, name], "Competitor added — first scan tomorrow morning.");
  };

  const remove = (name: string) => {
    if (busy) return;
    void save(
      items.filter((c) => c !== name),
      "Competitor removed.",
    );
  };

  return (
    <div className="card p-6">
      <h2 className="mb-1 font-display text-base font-semibold text-slate-900">
        Competitor Tracking
      </h2>
      <p className="mb-4 text-xs leading-relaxed text-slate-500">
        Your Competitor Research agent scans the web for these companies every morning and
        surfaces fresh mentions, launches, and moves on your dashboard.
      </p>
      {items.length > 0 ? (
        <div className="mb-3 flex flex-wrap gap-2">
          {items.map((name) => (
            <span
              key={name}
              className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50/80 px-3 py-1 text-xs font-medium text-blue-700"
            >
              {name}
              <button
                type="button"
                aria-label={`Remove ${name}`}
                onClick={() => remove(name)}
                disabled={busy}
                className="text-blue-400 transition-colors hover:text-rose-500"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="input max-w-md flex-1"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder="Competitor name, e.g. Acme Corp"
        />
        <button className="btn-primary text-xs" onClick={add} disabled={busy || !draft.trim()}>
          <Plus className="h-3.5 w-3.5" />
          {busy ? "Saving…" : "Track"}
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
}: {
  planTier: string;
  quota: number;
  used: number;
  stripeConfigured: boolean;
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
            {busy ? "Opening Checkout…" : "Upgrade to Starter"}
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

export function TestOutreachCard() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const checkReplies = async () => {
    setChecking(true);
    setNote(null);
    try {
      const res = await fetch("/api/replies/poll", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Check failed");
      const r = (json.result ?? {}) as {
        repliesFound?: number;
        matched?: number;
        mailboxesPolled?: number;
        errors?: string[];
      };
      if ((r.errors?.length ?? 0) > 0) {
        const first = r.errors?.[0] ?? "";
        setNote(
          /invalid_?grant|invalid_?token/i.test(first)
            ? "Your Gmail connection expired — while gdeck is in Google's testing mode, Google expires mailbox connections every 7 days. Fix: remove and reconnect your mailbox below (one click), then check again."
            : /403|401|insufficient|unauthorized/i.test(first)
              ? `Gmail refused the inbox check (${first.slice(0, 120)}). Fix: disconnect and reconnect your sending mailbox below so it re-grants read access.`
              : `Inbox check hit an error: ${first.slice(0, 140)}`,
        );
      } else if ((r.mailboxesPolled ?? 0) === 0) {
        setNote("No active mailbox to check — connect Gmail below first.");
      } else if ((r.matched ?? 0) > 0) {
        setNote("✓ Reply detected! Open Interested Buyers to see the alert.");
      } else if ((r.repliesFound ?? 0) > 0) {
        setNote("Inbox checked — new mail found, but it did not match an outreach thread. Reply to the test outreach email first, then check again.");
      } else {
        setNote("Inbox checked — nothing new yet. Reply to the test outreach email, then press this again.");
      }
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setChecking(false);
    }
  };

  const send = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/outreach/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Send failed");
      setNote(
        `✓ Sent from ${json.from} to ${json.sentTo}. Now reply from that inbox — gdeck will detect it within a few minutes and fire a real alert.`,
      );
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-6">
      <h3 className="text-base font-extrabold tracking-tight text-slate-900">Test the full loop</h3>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        Send a real outreach email to any address you control (like a second Gmail), reply from
        there, and watch gdeck detect the reply, classify it with Max Ai, and fire a real alert —
        the exact prospect journey, end to end. Replies from the sending mailbox itself are
        ignored on purpose, so use a different address.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="your-second-email@gmail.com"
          className="input min-w-[220px] flex-1 text-sm"
        />
        <button className="btn-secondary text-xs" onClick={send} disabled={busy || checking || !email.trim()}>
          {busy ? "Sending…" : "Send Test Outreach"}
        </button>
        <button className="btn-secondary text-xs" onClick={checkReplies} disabled={busy || checking}>
          {checking ? "Checking…" : "Check for replies now"}
        </button>
      </div>
      {note ? (
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
          {note}
        </p>
      ) : null}
    </div>
  );
}

/** Daily send limit — user-selectable 1..max with deliverability warnings. */
export function DailySendLimitCard({
  current,
  max,
  sentToday,
}: {
  current: number;
  max: number;
  sentToday: number;
}) {
  const router = useRouter();
  const [value, setValue] = useState(current);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const dirty = value !== current;
  const needsAck = value > 5 && dirty;
  const risk: "safe" | "elevated" | "high" = value <= 5 ? "safe" : value <= 10 ? "elevated" : "high";

  const riskMeta = {
    safe: {
      badge: "emerald" as const,
      label: "Safe zone",
      tone: "border-emerald-200 bg-emerald-50/80 text-emerald-800",
      text: "1–5 cold emails/day almost never triggers spam filters. This is what we recommend for healthy long-term deliverability — slow, human, consistent.",
    },
    elevated: {
      badge: "amber" as const,
      label: "Elevated spam risk",
      tone: "border-amber-200 bg-amber-50/80 text-amber-800",
      text: "Above 5/day, Gmail and Outlook start scrutinizing your sending pattern. Expect a growing share of messages to land in spam — especially from a mailbox that isn't months old and warmed up.",
    },
    high: {
      badge: "rose" as const,
      label: "High spam risk",
      tone: "border-rose-200 bg-rose-50/80 text-rose-800",
      text: "11–15 cold emails/day from one inbox is a classic spammer pattern. Likely consequences: most messages land in spam, Gmail throttles or temporarily locks your account, and your address reputation can be permanently damaged — hurting even your normal business email. If you go this high, warm up gradually (start at 5, add 1–2 every few days).",
    },
  }[risk];

  const save = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ safety: { dailyLimit: value } }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Save failed");
      setAck(false);
      setNote(`Daily limit set to ${value} email${value === 1 ? "" : "s"}/day across all your mailboxes.`);
      router.refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-6">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="text-base font-extrabold tracking-tight text-slate-900">
          Daily send limit
        </h3>
        <Badge tone={riskMeta.badge}>{riskMeta.label}</Badge>
      </div>
      <p className="text-xs leading-relaxed text-slate-500">
        The most outreach emails gdeck will send per day, spread across business hours with
        human-like pauses. Sent today:{" "}
        <span className="font-semibold tabular-nums text-slate-700">
          {sentToday}/{current}
        </span>
      </p>

      <div className="mt-4 flex items-center gap-4">
        <input
          type="range"
          min={1}
          max={max}
          step={1}
          value={value}
          onChange={(e) => setValue(Number(e.target.value))}
          className="h-2 flex-1 cursor-pointer accent-blue-600"
          aria-label="Daily send limit"
        />
        <span className="w-24 shrink-0 rounded-lg border border-blue-100 bg-white px-2 py-1.5 text-center font-mono text-sm font-bold tabular-nums text-slate-900">
          {value} / day
        </span>
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] font-medium text-slate-400">
        <span>1</span>
        <span className={value <= 5 ? "text-emerald-600" : ""}>≤5 recommended</span>
        <span>{max} max</span>
      </div>

      <div className={`mt-3 rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${riskMeta.tone}`}>
        <span className="font-bold">{risk === "safe" ? "✓ " : risk === "elevated" ? "⚠ " : "⛔ "}</span>
        {riskMeta.text}
      </div>

      {needsAck ? (
        <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3">
          <input
            type="checkbox"
            checked={ack}
            onChange={(e) => setAck(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
          />
          <span className="text-xs leading-relaxed text-slate-700">
            I understand that sending more than 5 cold emails per day can damage my sender
            reputation and deliverability, and I accept that risk.
          </span>
        </label>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          className="btn-primary text-xs"
          onClick={save}
          disabled={busy || !dirty || (needsAck && !ack)}
        >
          {busy ? "Saving…" : "Save Daily Limit"}
        </button>
        {note ? <span className="text-xs font-medium text-blue-700">{note}</span> : null}
      </div>
    </div>
  );
}

export function SendingModeCard({
  campaign,
}: {
  campaign: { id: string; businessName: string; approvalMode: string } | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState(campaign?.approvalMode ?? "APPROVAL");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (!campaign) return null;

  const choose = async (m: "APPROVAL" | "AUTOPILOT") => {
    setBusy(true);
    setNote(null);
    setMode(m);
    try {
      const res = await fetch(`/api/campaigns/${campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvalMode: m }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Failed to save");
      setNote(
        m === "AUTOPILOT"
          ? "Full Auto on — gdeck drafts and sends by itself. Daily cap, business hours, and bounce protection still guard every send."
          : "Review mode on — every draft waits in your queue until you approve it.",
      );
      router.refresh();
    } catch (err) {
      setMode(campaign.approvalMode);
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const options = [
    {
      value: "APPROVAL" as const,
      title: "Review first",
      desc: "Every AI draft waits in your queue. Nothing sends until you approve it.",
    },
    {
      value: "AUTOPILOT" as const,
      title: "Full Auto",
      desc: "gdeck scans for new prospects every morning, drafts, and sends by itself. Your daily send limit, business hours, and bounce protection always apply.",
    },
  ];

  return (
    <div className="card p-6">
      <h3 className="text-base font-extrabold tracking-tight text-slate-900">Sending mode</h3>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        How outreach leaves your mailbox for &ldquo;{campaign.businessName}&rdquo;.
      </p>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {options.map((opt) => {
          const active = mode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => choose(opt.value)}
              disabled={busy}
              className={`rounded-xl border px-4 py-3.5 text-left transition-all ${
                active
                  ? "border-blue-500 bg-blue-50/70 shadow-sm ring-1 ring-blue-500/30"
                  : "border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/40"
              }`}
            >
              <p className={`text-sm font-bold ${active ? "text-blue-700" : "text-slate-800"}`}>
                {opt.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{opt.desc}</p>
            </button>
          );
        })}
      </div>
      {note ? (
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
          {note}
        </p>
      ) : null}
    </div>
  );
}
