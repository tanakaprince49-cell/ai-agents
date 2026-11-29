import { decryptSecret } from "@/lib/crypto";
import { env } from "@/lib/env";
import { parseJsonField } from "@/lib/utils";
import type { MailboxConfig } from "@/lib/mail/types";

import { parseRawMessage } from "@/lib/mail/mime";
import type { InboundReply, MailTransport, SendRequest, SendResult } from "@/lib/mail/types";
import type { Transporter } from "nodemailer";

export function resolveSmtpConfig(rawConfig: unknown): MailboxConfig {
  const cfg = parseJsonField<MailboxConfig>(rawConfig, {});
  return {
    smtpHost: cfg.smtpHost || env.smtp.host,
    smtpPort: cfg.smtpPort || env.smtp.port,
    smtpUser: cfg.smtpUser || env.smtp.user,
    smtpPass: decryptSecret(cfg.smtpPass as string) || env.smtp.pass,
    smtpFrom: cfg.smtpFrom || env.smtp.from,
    imapHost: cfg.imapHost || env.imap.host,
    imapPort: cfg.imapPort || env.imap.port,
    imapUser: cfg.imapUser || env.imap.user,
    imapPass: decryptSecret(cfg.imapPass as string) || env.imap.pass,
    imapTls: cfg.imapTls ?? env.imap.tls,
  };
}

/** Standard SMTP (nodemailer) send + IMAP (imapflow) reply polling — for
 *  secondary/warmed outreach domains. */
export class SmtpTransport implements MailTransport {
  readonly provider = "SMTP" as const;

  private async transporter(cfg: MailboxConfig): Promise<Transporter> {
    const nodemailer = await import("nodemailer");
    if (!cfg.smtpHost) {
      throw new Error("SMTP host not configured on the mailbox (or SMTP_HOST env missing).");
    }
    return nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort ?? 587,
      secure: (cfg.smtpPort ?? 587) === 465,
      auth: cfg.smtpUser ? { user: cfg.smtpUser, pass: cfg.smtpPass } : undefined,
    });
  }

  async send(req: SendRequest): Promise<SendResult> {
    const cfg = resolveSmtpConfig(req.config);
    const transporter = await this.transporter(cfg);
    try {
      const info = await transporter.sendMail({
        from: req.from,
        to: req.to,
        subject: req.subject,
        text: req.text,
        html: req.html,
        messageId: req.messageId,
        inReplyTo: req.inReplyTo,
        references: req.references,
      });
      return { messageId: info.messageId || req.messageId };
    } finally {
      transporter.close();
    }
  }

  async pollReplies(
    mailbox: { id: string; email: string; config: unknown },
    since: Date,
  ): Promise<InboundReply[]> {
    const cfg = resolveSmtpConfig(mailbox.config);
    if (!cfg.imapHost || !cfg.imapUser) return [];

    const { ImapFlow } = await import("imapflow");
    const client = new ImapFlow({
      host: cfg.imapHost,
      port: cfg.imapPort ?? 993,
      secure: cfg.imapTls ?? true,
      auth: { user: cfg.imapUser, pass: cfg.imapPass ?? "" },
      logger: false,
    });

    const replies: InboundReply[] = [];
    try {
      await client.connect();
      const lock = await client.getMailboxLock("INBOX");
      try {
        const found = await client.search({ since });
        if (!found) throw new Error("No messages matched the poll query");
        const uids = Array.isArray(found) ? found : [];
        for await (const msg of client.fetch(uids, { uid: true, source: true })) {
          if (!msg.source) continue;
          const raw = msg.source.toString("utf8");
          const { headers, text } = parseRawMessage(raw);
          const fromRaw = headers["from"] ?? "";
          const emailMatch = fromRaw.match(/<([^>]+)>/);
          const fromEmail = (emailMatch ? emailMatch[1] : fromRaw).trim().toLowerCase();
          if (fromEmail === mailbox.email.toLowerCase()) continue;
          if (fromEmail === (cfg.imapUser ?? "").toLowerCase()) continue;

          replies.push({
            fromEmail,
            fromName: (fromRaw.split("<")[0] ?? "").replace(/"/g, "").trim(),
            subject: headers["subject"] ?? "(no subject)",
            text: text.slice(0, 6000),
            inReplyTo: headers["in-reply-to"] ?? headers["references"] ?? undefined,
            receivedAt: headers["date"] ? new Date(headers["date"]) : new Date(),
          });
        }
      } finally {
        lock.release();
      }
      await client.logout();
    } catch (err) {
      console.warn(`[imap] poll failed for ${mailbox.email}:`, err);
    }
    return replies;
  }

  async verify(config?: unknown): Promise<{ ok: boolean; message: string }> {
    try {
      const cfg = resolveSmtpConfig(config ?? {});
      const transporter = await this.transporter(cfg);
      try {
        await transporter.verify();
      } finally {
        transporter.close();
      }
      return { ok: true, message: `SMTP ${cfg.smtpHost}:${cfg.smtpPort} ready` };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : String(err) };
    }
  }
}
