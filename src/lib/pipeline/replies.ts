import { IntentCategory, MessageDirection, MessageStatus } from "@/lib/enums";
import { classifyReply } from "@/lib/ai";
import { dispatchLeadAlert } from "@/lib/alerts/dispatcher";
import { createMeetSpace } from "@/lib/meet";
import {
  createGmailDraft,
  ensureGmailLabel,
  labelGmailMessage,
  resolveGmailConfig,
} from "@/lib/mail/gmail-transport";
import { decryptMailboxConfig } from "@/lib/mail";
import { getWorkspaceSettings } from "@/lib/workspace";
import { db } from "@/lib/db";
import type { InboundReply } from "@/lib/mail/types";
import { cancelPendingMessagesForLead, parseJsonField } from "@/lib/workspace";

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
  const workspace = await db.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: { settings: true },
  });
  const schedulingLink =
    getWorkspaceSettings(workspace).schedulingLink?.trim() || null;

  const classification = await classifyReply({
    outboundSubject: matched.subject ?? "",
    outboundBody: matched.body,
    replyFrom: inbound.fromEmail,
    replySubject: inbound.subject,
    replyText: inbound.text,
    hint: opts.hint,
    workspaceId,
    schedulingLink,
  });

  // Positive intent: guarantee a way to book — the owner's scheduling link,
  // or a freshly created Google Meet space when none is set.
  let meetingLink: string | null = null;
  if (classification.intentCategory === IntentCategory.POSITIVE_INTEREST) {
    if (schedulingLink) {
      meetingLink = schedulingLink;
    } else if (mailbox.provider === "GMAIL_API") {
      meetingLink = await createMeetSpace(resolveGmailConfig(decryptMailboxConfig(mailbox.config)));
    }
    if (meetingLink && !classification.suggestedReply.includes(meetingLink)) {
      classification.suggestedReply = `${
        classification.suggestedReply
      }\n\nYou can grab a time with me here: ${meetingLink}`.trim();
    }
  }

  // Gmail integration niceties (best-effort — never block ingestion):
  // label the processed reply so the owner can filter gdeck activity in
  // Gmail, and for hot leads stage the suggested reply as a Gmail DRAFT in
  // the original thread, ready to review and send.
  if (mailbox.provider === "GMAIL_API") {
    try {
      const gmailCfg = resolveGmailConfig(decryptMailboxConfig(mailbox.config));
      const cfgParsed = JSON.parse(mailbox.config ?? "{}") as Record<string, unknown>;
      let labelId = typeof cfgParsed.gdeckLabelId === "string" ? cfgParsed.gdeckLabelId : null;
      if (!labelId) {
        labelId = await ensureGmailLabel(gmailCfg, "gdeck");
        if (labelId) {
          await db.mailbox.update({
            where: { id: mailbox.id },
            data: { config: JSON.stringify({ ...cfgParsed, gdeckLabelId: labelId }) },
          });
        }
      }
      if (labelId && inbound.gmailMessageId) {
        await labelGmailMessage(gmailCfg, inbound.gmailMessageId, labelId);
      }
      if (classification.intentCategory === IntentCategory.POSITIVE_INTEREST && lead.email) {
        await createGmailDraft(gmailCfg, {
          to: lead.email,
          subject: `Re: ${matched.subject ?? inbound.subject}`,
          text: classification.suggestedReply,
          threadId: inbound.threadId,
        });
      }
    } catch (err) {
      console.warn("[replies] gmail draft/label skipped:", err instanceof Error ? err.message : err);
    }
  }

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
            meetingLink,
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
            meetingLink,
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
