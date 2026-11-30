import { apiError, ok, readJson } from "@/lib/api";
import { encryptSecret } from "@/lib/crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { resolveSmtpConfig, SmtpTransport } from "@/lib/mail/smtp-transport";
import { ensureDefaultWorkspace } from "@/lib/workspace";

type Body = {
  provider?: "GMAIL_API" | "SMTP";
  label?: string;
  email?: string;
  dailyLimit?: number;
  config?: {
    clientId?: string;
    clientSecret?: string;
    refreshToken?: string;
    userEmail?: string;
    smtpHost?: string;
    smtpPort?: number;
    smtpUser?: string;
    smtpPass?: string;
    smtpFrom?: string;
    imapHost?: string;
    imapPort?: number;
    imapUser?: string;
    imapPass?: string;
    imapTls?: boolean;
  };
};

function encryptConfig(config: Body["config"]): Record<string, unknown> {
  const c = config ?? {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(c)) {
    if (value === undefined || value === null || value === "") continue;
    // secret-like fields are encrypted at rest (AES-256-GCM)
    if (/pass|token|secret/i.test(key) && typeof value === "string") {
      out[key] = encryptSecret(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

export async function POST(req: Request) {
  try {
    const ws = await ensureDefaultWorkspace();
    const body = await readJson<Body>(req);

    const provider = body.provider ?? "SMTP";
    const email =
      body.email ||
      (provider === "GMAIL_API"
        ? env.gmail.userEmail || "gmail-mailbox"
        : env.smtp.user || env.smtp.from || "smtp-mailbox");

    // VERIFY BEFORE SAVE: an SMTP mailbox is only created after a real
    // connection succeeds — no verified credentials, no "connected" state.
    let verifyMessage = "";
    if (provider === "SMTP") {
      const resolved = resolveSmtpConfig(body.config ?? {});
      if (!resolved.smtpHost || !resolved.smtpUser || !resolved.smtpPass) {
        throw new Error(
          "SMTP host, user and password are required — there is no SMTP fallback configured on the server, so nothing was saved.",
        );
      }
      const verification = await new SmtpTransport().verify(body.config ?? {});
      if (!verification.ok) {
        throw new Error(
          `SMTP verification failed: ${verification.message}. Check the host, port, user and password — nothing was saved.`,
        );
      }
      verifyMessage = verification.message;
    }

    const mailbox = await db.mailbox.create({
      data: {
        workspaceId: ws.id,
        provider,
        label: body.label || `${provider.toLowerCase()} mailbox`,
        email,
        dailyLimit: Math.min(
          Math.max(1, Math.round(Number(body.dailyLimit ?? env.mailboxDailyLimitDefault)) || env.mailboxDailyLimitDefault),
          env.maxMailboxDailyLimit,
        ),
        config: JSON.stringify(encryptConfig(body.config)),
        status: "ACTIVE",
      },
    });

    // first mailbox becomes primary
    const count = await db.mailbox.count({ where: { workspaceId: ws.id } });
    if (count === 1) {
      await db.mailbox.update({ where: { id: mailbox.id }, data: { isPrimary: true } });
    }

    return ok({
      mailbox: { id: mailbox.id, provider: mailbox.provider, email: mailbox.email },
      message: verifyMessage
        ? `SMTP verified and connected — ${verifyMessage}`
        : "Mailbox connected",
    });
  } catch (err) {
    return apiError(err);
  }
}
