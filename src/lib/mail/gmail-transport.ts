import { OAuth2Client } from "google-auth-library";
import { env } from "@/lib/env";
import { parseJsonField } from "@/lib/utils";
import { maskSecret } from "@/lib/crypto";
import type { MailboxConfig } from "@/lib/mail/types";
import { buildMime, fromBase64Url, generateMessageId, parseEmailAddress, toBase64Url } from "@/lib/mail/mime";
import type { InboundReply, MailTransport, SendRequest, SendResult } from "@/lib/mail/types";

const GMAIL_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

type GmailHeader = { name: string; value: string };
type GmailMessage = {
  id: string;
  threadId: string;
  payload?: {
    headers?: GmailHeader[];
    body?: { data?: string };
    parts?: {
      mimeType?: string;
      body?: { data?: string };
      parts?: unknown[];
    }[];
  };
};

export function resolveGmailConfig(rawConfig: unknown): MailboxConfig {
  const cfg = parseJsonField<MailboxConfig>(rawConfig, {});
  return {
    clientId: cfg.clientId || env.gmail.clientId,
    clientSecret: cfg.clientSecret || env.gmail.clientSecret,
    refreshToken: cfg.refreshToken || env.gmail.refreshToken,
    userEmail: cfg.userEmail || env.gmail.userEmail,
  };
}

async function getAccessToken(cfg: MailboxConfig): Promise<string> {
  if (!cfg.clientId || !cfg.clientSecret || !cfg.refreshToken) {
    throw new Error(
      "Gmail OAuth not configured — set clientId/clientSecret/refreshToken on the mailbox (or GMAIL_* env vars).",
    );
  }
  const client = new OAuth2Client(cfg.clientId, cfg.clientSecret);
  client.setCredentials({ refresh_token: cfg.refreshToken });
  const { token } = await client.getAccessToken();
  if (!token) throw new Error("Could not obtain Gmail access token from refresh token");
  return token;
}

/** Gmail API adapter: OAuth2 send via the `raw` MIME endpoint + thread tracking. */
/** Create a Gmail DRAFT reply inside the original thread (gmail.compose) —
 *  the suggested reply sits in the owner's Gmail Drafts, ready to review/send. */
export async function createGmailDraft(
  cfg: MailboxConfig,
  draft: { to: string; subject: string; text: string; threadId?: string; inReplyTo?: string },
): Promise<boolean> {
  try {
    const token = await getAccessToken(cfg);
    const raw = toBase64Url(
      buildMime({
        from: cfg.userEmail ?? "me",
        to: draft.to,
        subject: draft.subject,
        text: draft.text,
        messageId: generateMessageId("draft"),
        inReplyTo: draft.inReplyTo,
        references: draft.inReplyTo,
      }),
    );
    const res = await fetch(`${GMAIL_BASE}/drafts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: { raw, threadId: draft.threadId } }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) console.warn(`[gmail] draft create failed (${res.status})`);
    return res.ok;
  } catch (err) {
    console.warn("[gmail] draft create error:", err instanceof Error ? err.message : err);
    return false;
  }
}

/** Ensure a Gmail label exists and return its id (gmail.modify). */
export async function ensureGmailLabel(cfg: MailboxConfig, name: string): Promise<string | null> {
  try {
    const token = await getAccessToken(cfg);
    const list = await fetch(`${GMAIL_BASE}/labels`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (list.ok) {
      const data = (await list.json()) as { labels?: { id: string; name: string }[] };
      const found = data.labels?.find((l) => l.name === name);
      if (found) return found.id;
    }
    const created = await fetch(`${GMAIL_BASE}/labels`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name, labelListVisibility: "labelShow", messageListVisibility: "show" }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!created.ok) return null;
    return ((await created.json()) as { id: string }).id ?? null;
  } catch {
    return null;
  }
}

/** Apply a label to a message (gmail.modify) — used to mark replies gdeck processed. */
export async function labelGmailMessage(
  cfg: MailboxConfig,
  gmailMessageId: string,
  labelId: string,
): Promise<void> {
  try {
    const token = await getAccessToken(cfg);
    await fetch(`${GMAIL_BASE}/messages/${gmailMessageId}/modify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ addLabelIds: [labelId] }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    /* labeling is cosmetic — never break ingestion */
  }
}

export class GmailTransport implements MailTransport {
  readonly provider = "GMAIL_API" as const;

  async send(req: SendRequest): Promise<SendResult> {
    const cfg = resolveGmailConfig(req.config);
    return this.sendWithConfig(req, cfg);
  }

  async sendWithConfig(req: SendRequest, cfg: MailboxConfig): Promise<SendResult> {
    const token = await getAccessToken(cfg);
    const mime = buildMime(req);
    const body: Record<string, unknown> = { raw: toBase64Url(mime) };
    if (req.threadId) body.threadId = req.threadId;

    const res = await fetch(`${GMAIL_BASE}/messages/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Gmail send failed (${res.status}): ${text.slice(0, 300)}`);
    }
    const json = (await res.json()) as { id: string; threadId: string };
    return { messageId: req.messageId, threadId: json.threadId };
  }

  async pollReplies(
    mailbox: { id: string; email: string; config: unknown },
    since: Date,
  ): Promise<InboundReply[]> {
    const cfg = resolveGmailConfig(mailbox.config);
    const token = await getAccessToken(cfg);

    const newerThanDays = Math.max(1, Math.ceil((Date.now() - since.getTime()) / 86_400_000));
    const query = `in:inbox -from:me newer_than:${Math.min(newerThanDays, 7)}d`;
    const listUrl = `${GMAIL_BASE}/messages?maxResults=25&q=${encodeURIComponent(query)}`;
    const listRes = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!listRes.ok) throw new Error(`Gmail list failed (${listRes.status})`);
    const list = (await listRes.json()) as { messages?: { id: string }[] };
    if (!list.messages?.length) return [];

    const replies: InboundReply[] = [];
    for (const item of list.messages) {
      const res = await fetch(`${GMAIL_BASE}/messages/${item.id}?format=full`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) continue;
      const msg = (await res.json()) as GmailMessage;
      const headers = Object.fromEntries(
        (msg.payload?.headers ?? []).map((h) => [h.name.toLowerCase(), h.value]),
      );
      const fromRaw = headers["from"] ?? "";
      const { email: fromEmail, name: fromName } = parseEmailAddress(fromRaw);
      if (fromEmail === mailbox.email.toLowerCase()) continue;

      const text = extractText(msg.payload);
      replies.push({
        gmailMessageId: item.id,
        fromEmail,
        fromName,
        subject: headers["subject"] ?? "(no subject)",
        text: text.slice(0, 6000),
        inReplyTo: headers["in-reply-to"] ?? undefined,
        threadId: msg.threadId,
        receivedAt: headers["date"] ? new Date(headers["date"]) : new Date(),
      });
    }
    return replies;
  }

  async verify(config?: unknown): Promise<{ ok: boolean; message: string }> {
    const cfg = resolveGmailConfig(config ?? {});
    try {
      const token = await getAccessToken(cfg);
      const res = await fetch(`${GMAIL_BASE}/profile`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) return { ok: false, message: `Gmail profile check failed (${res.status})` };
      const profile = (await res.json()) as { emailAddress?: string };
      return { ok: true, message: `Connected as ${profile.emailAddress ?? "unknown"} (refresh token ${maskSecret(cfg.refreshToken ?? "")})` };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : String(err) };
    }
  }
}

function extractText(payload: GmailMessage["payload"]): string {
  if (!payload) return "";
  if (payload.body?.data) return fromBase64Url(payload.body.data);
  for (const part of payload.parts ?? []) {
    if (part.mimeType === "text/plain" && part.body?.data) return fromBase64Url(part.body.data);
  }
  for (const part of payload.parts ?? []) {
    if (part.mimeType === "text/html" && part.body?.data) {
      return fromBase64Url(part.body.data)
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ");
    }
  }
  return "";
}
