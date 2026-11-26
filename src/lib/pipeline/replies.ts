import { IntentCategory, MessageDirection, MessageStatus } from "@/lib/enums";
import { classifyReply } from "@/lib/ai";
import { dispatchLeadAlert } from "@/lib/alerts/dispatcher";
import { db } from "@/lib/db";
import type { InboundReply } from "@/lib/mail/types";
import { cancelPendingMessagesForLead, parseJsonField } from "@/lib/workspace";
import { firstName } from "@/lib/utils";

type TranscriptEntry = {
  direction: string;
  subject: string | null;
  body: string;
  at: string;
  mailbox?: string;
};

export async function buildTranscript(workspaceId: string, leadId: string): Promise<TranscriptEntry[]> {
  const messages = await db.outreachMessage.findMany({
    where: { workspaceId, leadId },
    orderBy: { createdAt: "asc" },
    include: { mailbox: { select: { email: true } } },
  });
  return messages.map((m) => ({
    direction: m.direction,
    subject: m.subject,
    body: m.body,
    at: (m.sentAt ?? m.createdAt).toISOString(),
    mailbox: m.mailbox?.email ?? undefined,
  }));
}

/**
 * Stage 4: match an inbound reply to its outreach thread, classify intent with
 * Gemini structured JSON, then take automated actions + instant owner alerts.
 */
export async function ingestInboundReply(
  workspaceId: string,
  mailboxId: string,
  inbound: InboundReply,
  opts: { hint?: string } = {},
) {
  const mailbox = await db.mailbox.findUniqueOrThrow({ where: { id: mailboxId } });

  // 1. Thread matching: In-Reply-To/References header → our stored messageId,
  //    then Gmail threadId, then same-lead email fallback.
  const sentMessages = await db.outreachMessage.findMany({
    where: {
      workspaceId,
      mailboxId,
      direction: MessageDirection.OUTBOUND,
      status: MessageStatus.SENT,
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { lead: true },
  });

  const refs = `${inbound.inReplyTo ?? ""}`;
  const matched =
    sentMessages.find((m) => {
      const headers = parseJsonField<{ messageId?: string }>(m.headers, {});
      return headers.messageId ? refs.includes(headers.messageId) : false;
    }) ??
    (inbound.threadId
      ? sentMessages.find((m) => m.threadId && m.threadId === inbound.threadId)
      : undefined) ??
    sentMessages.find((m) => m.lead?.email?.toLowerCase() === inbound.fromEmail.toLowerCase()) ??
    null;

  if (!matched || !matched.lead) {
    return null; // unrelated email — ignore
  }
  const lead = matched.lead;

  // 2. Record the inbound message on the thread
  const inboundMessage = await db.outreachMessage.create({
    data: {
      workspaceId,
      leadId: lead.id,
      campaignId: matched.campaignId,
      mailboxId,
      direction: MessageDirection.INBOUND,
      subject: inbound.subject,
      body: inbound.text,
      threadId: inbound.threadId ?? matched.threadId,
      headers: JSON.stringify({ from: inbound.fromEmail, name: inbound.fromName }),
      status: MessageStatus.SENT,
      sentAt: inbound.receivedAt ?? new Date(),
    },
  });

  await db.lead.update({
    where: { id: lead.id },
    data: { status: lead.status === "HOT" ? "HOT" : "REPLIED" },
  });

  // 3. Classify intent (Gemini structured JSON)
  const classification = await classifyReply({
    outboundSubject: matched.subject ?? "",
    outboundBody: matched.body,
    replyFrom: inbound.fromEmail,
    replySubject: inbound.subject,
    replyText: inbound.text,
    hint: opts.hint,
  });

  // 4. Automated actions
  if (
    classification.intentCategory === IntentCategory.UNSUBSCRIBE_OPT_OUT ||
    classification.intentCategory === IntentCategory.BOUNCE_OR_OOO
  ) {
    const reason =
      classification.intentCategory === IntentCategory.UNSUBSCRIBE_OPT_OUT
        ? "Prospect opted out of outreach"
        : "Email bounced / auto-reply indicates address issues";
    await cancelPendingMessagesForLead(lead.id);
    await db.lead.update({
      where: { id: lead.id },
      data: { status: "SUPPRESSED", verificationStatus: "SUPPRESSED" },
    });
    await db.suppressionEntry.upsert({
      where: { email: inbound.fromEmail.toLowerCase() },
      update: { reason },
      create: {
        workspaceId,
        email: inbound.fromEmail.toLowerCase(),
        domain: inbound.fromEmail.split("@")[1] ?? null,
        reason,
      },
    });
    if (matched.mailboxId) {
      const m = await db.mailbox.findUniqueOrThrow({ where: { id: matched.mailboxId } });
      await db.mailbox.update({
        where: { id: matched.mailboxId },
        data: { bounceCount: m.bounceCount + (classification.intentCategory === IntentCategory.BOUNCE_OR_OOO ? 1 : 0) },
      });
    }
    return { lead, classification, alert: null, suppressed: true };
  }

  // 5. POSITIVE_INTEREST → instant owner alert (speed-to-lead)
  if (classification.intentCategory === IntentCategory.POSITIVE_INTEREST) {
    await db.lead.update({ where: { id: lead.id }, data: { status: "HOT" } });
    const transcript = await buildTranscript(workspaceId, lead.id);
    const openAlert = await db.leadReplyAlert.findFirst({
      where: { leadId: lead.id, acknowledgedAt: null },
    });
    const transcriptJson = JSON.stringify(transcript);
    const alert = openAlert
      ? await db.leadReplyAlert.update({
          where: { id: openAlert.id },
          data: {
            messageId: inboundMessage.id,
            intentCategory: classification.intentCategory,
            summary: classification.summary,
            suggestedReply: classification.suggestedReply,
            transcript: transcriptJson,
            alertedAt: new Date(),
          },
        })
      : await db.leadReplyAlert.create({
          data: {
            workspaceId,
            leadId: lead.id,
            messageId: inboundMessage.id,
            intentCategory: classification.intentCategory,
            summary: classification.summary,
            suggestedReply: classification.suggestedReply,
            transcript: transcriptJson,
            urgencyMinutes: 15,
          },
        });

    const channelResults = await dispatchLeadAlert({ workspaceId, alertId: alert.id });
    await db.leadReplyAlert.update({
      where: { id: alert.id },
      data: { channelResults: JSON.stringify(channelResults) },
    });

    return { lead, classification, alert, suppressed: false };
  }

  return { lead, classification, alert: null, suppressed: false };
}

const POSITIVE_SIMULATIONS = [
  {
    subject: "Re: Your email",
    text: "Hi, thanks for reaching out — your timing is actually perfect. We've been losing enquiries to missed calls and this sounds like exactly what we need. Could you send over pricing, and do you have 15 minutes free on Thursday afternoon?",
  },
  {
    subject: "Re: Quick question",
    text: "Interesting — we were literally just talking about this problem yesterday. I'd like to hear more. What does onboarding look like and how soon could we start?",
  },
  {
    subject: "Re: Quick idea",
    text: "Yes, this caught my attention. Please tell me more about how it works and what the cost looks like. I'm free for a short call this week.",
  },
];

/** Demo Mode: fabricate a realistic positive reply on a sent thread and push it
 *  through the full classification + alert pipeline. No real emails involved. */
export async function simulatePositiveReply(workspaceId: string, leadId?: string) {
  const sent = await db.outreachMessage.findMany({
    where: {
      workspaceId,
      direction: MessageDirection.OUTBOUND,
      status: MessageStatus.SENT,
    },
    include: { lead: true, mailbox: true },
    orderBy: { sentAt: "desc" },
    take: 50,
  });
  const pool = leadId ? sent.filter((m) => m.leadId === leadId) : sent;
  if (pool.length === 0) {
    throw new Error("No sent outreach to simulate a reply on — approve and send some emails first.");
  }
  const target = pool[Math.floor(Math.random() * pool.length)];
  const simulation = POSITIVE_SIMULATIONS[Math.floor(Math.random() * POSITIVE_SIMULATIONS.length)];

  const sandboxMailbox =
    target.mailbox ??
    (await db.mailbox.findFirst({ where: { workspaceId, provider: "SANDBOX" } }));
  if (!sandboxMailbox) throw new Error("No mailbox available for simulation.");

  const lead = target.lead;
  if (!lead) throw new Error("Thread has no lead.");

  const result = await ingestInboundReply(
    workspaceId,
    sandboxMailbox.id,
    {
      fromEmail: lead.email ?? `owner@${lead.domain ?? "example.com"}`,
      fromName: lead.contactName ?? lead.companyName,
      subject: simulation.subject,
      text: `Hi ${firstName(null)},\n\n${simulation.text}\n\n— ${lead.contactName ?? lead.companyName}`,
      threadId: target.threadId ?? undefined,
      receivedAt: new Date(),
    },
    { hint: IntentCategory.POSITIVE_INTEREST },
  );

  if (!result) throw new Error("Simulation thread matching failed.");
  return result;
}
