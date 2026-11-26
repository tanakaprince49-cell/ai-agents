import type { Mailbox } from "@prisma/client";
import { MailboxProvider } from "@/lib/enums";
import { parseJsonField } from "@/lib/utils";
import { decryptSecret } from "@/lib/crypto";
import { env } from "@/lib/env";
import type { MailboxConfig, MailTransport } from "@/lib/mail/types";
import { SandboxTransport } from "@/lib/mail/sandbox-transport";
import { GmailTransport, resolveGmailConfig } from "@/lib/mail/gmail-transport";
import { SmtpTransport, resolveSmtpConfig } from "@/lib/mail/smtp-transport";

const SANDBOX = new SandboxTransport();
const GMAIL = new GmailTransport();
const SMTP = new SmtpTransport();

export function transportForProvider(provider: string): MailTransport {
  switch (provider) {
    case MailboxProvider.GMAIL_API:
      return GMAIL;
    case MailboxProvider.SMTP:
      return SMTP;
    default:
      return SANDBOX;
  }
}

export function transportForMailbox(mailbox: Pick<Mailbox, "provider">): MailTransport {
  return transportForProvider(mailbox.provider);
}

export function decryptMailboxConfig(config: unknown): MailboxConfig {
  const parsed = parseJsonField<Record<string, unknown>>(config, {});
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(parsed)) {
    // password-like fields are stored encrypted
    if (typeof value === "string" && /pass|token|secret/i.test(key)) {
      out[key] = decryptSecret(value);
    } else {
      out[key] = value;
    }
  }
  return out as MailboxConfig;
}

/** Attach the mailbox's decrypted config onto the send request so adapters
 *  use per-mailbox credentials with env-var fallbacks. */
export function withMailboxConfig<T extends { config?: unknown }>(req: T, mailbox: Pick<Mailbox, "provider" | "config">): T {
  if (mailbox.provider === MailboxProvider.GMAIL_API) {
    return { ...req, config: resolveGmailConfig(decryptMailboxConfig(mailbox.config)) };
  }
  if (mailbox.provider === MailboxProvider.SMTP) {
    return { ...req, config: resolveSmtpConfig(decryptMailboxConfig(mailbox.config)) };
  }
  return { ...req, config: {} };
}

export function defaultTransportName(): string {
  return env.demoMode ? "sandbox" : "sandbox";
}

export type { MailboxConfig, MailTransport } from "@/lib/mail/types";
