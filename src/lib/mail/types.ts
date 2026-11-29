import { MailboxProvider } from "@/lib/enums";

export type MailboxConfig = {
  // Gmail API
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
  userEmail?: string;
  // SMTP
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom?: string;
  // IMAP (reply polling)
  imapHost?: string;
  imapPort?: number;
  imapUser?: string;
  imapPass?: string;
  imapTls?: boolean;
};

export type SendRequest = {
  from: string;
  to: string;
  subject: string;
  text: string;
  /** Optional HTML part — sent as multipart/alternative alongside text. */
  html?: string;
  /** Our generated Message-ID for the outbound email (used for thread matching). */
  messageId: string;
  /** Threading when replying/following up. */
  inReplyTo?: string;
  references?: string;
  /** Gmail threadId to keep the reply inside the same Gmail thread. */
  threadId?: string;
  /** Decrypted mailbox config — used by adapters that need per-mailbox credentials. */
  config?: unknown;
};

export type SendResult = {
  messageId: string;
  threadId?: string;
};

export type InboundReply = {
  /** Gmail message id (Gmail provider only) — needed to label the message. */
  gmailMessageId?: string;
  fromEmail: string;
  fromName: string;
  subject: string;
  text: string;
  /** Message-ID(s) of OUR outbound email this replies to (from In-Reply-To/References). */
  inReplyTo?: string;
  threadId?: string;
  receivedAt?: Date;
};

export interface MailTransport {
  readonly provider: MailboxProvider;
  send(req: SendRequest): Promise<SendResult>;
  pollReplies(mailbox: {
    id: string;
    email: string;
    config: unknown;
  }, since: Date): Promise<InboundReply[]>;
  verify?(config?: unknown): Promise<{ ok: boolean; message: string }>;
}
