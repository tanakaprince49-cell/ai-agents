import crypto from "node:crypto";
import type { InboundReply, MailTransport, SendRequest, SendResult } from "@/lib/mail/types";

/**
 * Local Dry-Run / Sandbox transport: "sends" by writing to the database and
 * UI preview. No network calls, no real emails — the default during testing
 * and Demo Mode.
 */
export class SandboxTransport implements MailTransport {
  readonly provider = "SANDBOX" as const;

  async send(req: SendRequest): Promise<SendResult> {
    const messageId = `<sandbox-${crypto.randomBytes(8).toString("hex")}@leadpulse.local>`;
    console.log(
      `\x1b[36m[sandbox]\x1b[0m would send → ${req.to}\n  subject: ${req.subject}\n  id: ${messageId}`,
    );
    return { messageId, sandbox: true };
  }

  async pollReplies(): Promise<InboundReply[]> {
    // Replies are produced explicitly via the "Simulate Positive Reply"
    // endpoint, so polling is a no-op in the sandbox.
    return [];
  }

  async verify() {
    return { ok: true, message: "Sandbox transport is always ready (no real emails sent)." };
  }
}
