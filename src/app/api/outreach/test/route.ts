import { apiError, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { transportForMailbox, withMailboxConfig } from "@/lib/mail";
import { generateMessageId } from "@/lib/mail/mime";
import { ensureDefaultWorkspace } from "@/lib/workspace";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * POST /api/outreach/test  { email }
 *
 * Sends ONE real outreach email through the connected mailbox to an address
 * the owner chooses (e.g. their own second account). This exercises the full
 * loop end-to-end — send → reply → detect → classify → alert — without
 * touching real prospects. The lead it creates is clearly labelled and can
 * be deleted from the Leads page like any other.
 */
export async function POST(req: Request) {
  try {
    const { email } = (await req.json().catch(() => ({}))) as { email?: string };
    const target = (email ?? "").trim().toLowerCase();
    if (!EMAIL_RE.test(target)) {
      return apiError(new Error("Enter a valid email address."));
    }

    const ws = await ensureDefaultWorkspace();
    const mailbox = await db.mailbox.findFirst({
      where: { workspaceId: ws.id, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
    });
    if (!mailbox) {
      return apiError(new Error("Connect a mailbox first (Settings → Sending Mailboxes)."));
    }
    if (mailbox.email.toLowerCase() === target) {
      return apiError(
        new Error(
          "Pick a different address — gdeck intentionally ignores mail from the sending mailbox itself, so a reply from it would never be detected.",
        ),
      );
    }

    // Reusable, clearly-labelled test lead (one per address).
    let lead = await db.lead.findFirst({ where: { workspaceId: ws.id, email: target } });
    if (!lead) {
      lead = await db.lead.create({
        data: {
          workspaceId: ws.id,
          companyName: "Test Prospect Co",
          contactName: "Test Prospect",
          email: target,
          buyingSignal: "End-to-end test lead created from Settings",
          verificationStatus: "VALID",
          status: "CONTACTED",
        },
      });
    }

    const subject = "Quick question for Test Prospect Co";
    const body = [
      "Hi there,",
      "",
      "I came across your team and thought this might be relevant — gdeck spots companies",
      "showing live buying signals and helps you reach them while the timing is right.",
      "",
      "Open to a quick look this week?",
      "",
      "Best regards,",
      mailbox.email.split("@")[0],
    ].join("\n");

    const messageId = generateMessageId("out", mailbox.email.split("@")[1] ?? undefined);
    const transport = transportForMailbox(mailbox);
    const result = await transport.send(
      withMailboxConfig(
        { from: mailbox.email, to: target, subject, text: body, messageId, config: undefined },
        mailbox,
      ),
    );

    await db.outreachMessage.create({
      data: {
        workspaceId: ws.id,
        leadId: lead.id,
        mailboxId: mailbox.id,
        direction: "OUTBOUND",
        subject,
        body,
        status: "SENT",
        aiDraft: false,
        sentAt: new Date(),
        threadId: result.threadId ?? null,
        headers: JSON.stringify({ messageId }),
      },
    });

    return ok({ sentTo: target, from: mailbox.email });
  } catch (err) {
    return apiError(err);
  }
}
