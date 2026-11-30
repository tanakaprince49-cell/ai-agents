import { CampaignStatus, MessageDirection, MessageStatus } from "@/lib/enums";
import { draftEmails } from "@/lib/ai";
import { transportForProvider, withMailboxConfig } from "@/lib/mail";
import { isInvalidGrantError } from "@/lib/mail/gmail-transport";
import { generateMessageId } from "@/lib/mail/mime";
import { db } from "@/lib/db";
import {
  checkCanSendNow,
  getSafetyConfig,
  registerBounce,
  registerSend,
} from "@/lib/pipeline/safety";
import { cancelPendingMessagesForLead } from "@/lib/workspace";
import { emailBodyToHtml } from "@/lib/utils";

const DRAFT_BATCH = 5; // emails drafted per Gemini call (free-tier batching)

const isHardBounce = (message: string): boolean =>
  /550|551|553|invalid recipient|recipient (address )?rejected|address (does not exist|not found)|no mailbox/i.test(
    message,
  );

// ── Drafting ──────────────────────────────────────────────────────────────────

export async function draftForLeads(
  workspaceId: string,
  campaignId: string,
  leadIds: string[],
) {
  const campaign = await db.campaign.findFirstOrThrow({
    where: { id: campaignId, workspaceId },
  });
  const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const leads = await db.lead.findMany({
    where: { id: { in: leadIds }, workspaceId },
  });

  const created: { leadId: string; messageId: string }[] = [];
  for (let i = 0; i < leads.length; i += DRAFT_BATCH) {
    const batch = leads.slice(i, i + DRAFT_BATCH);
    const drafts = await draftEmails({
      offerSummary: campaign.offerSummary,
      valueProposition: campaign.valueProposition ?? undefined,
      senderName: campaign.senderName ?? "Founder",
      senderCompany: campaign.senderCompany ?? ws.name,
      workspaceId,
      leads: batch.map((l) => ({
        id: l.id,
        companyName: l.companyName,
        contactName: l.contactName,
        domain: l.domain,
        buyingSignal: l.buyingSignal,
      })),
    });

    const byId = new Map(drafts.map((d) => [d.id, d]));
    for (const lead of batch) {
      const draft = byId.get(lead.id);
      if (!draft) continue;

      const existing = await db.outreachMessage.findFirst({
        where: { leadId: lead.id, direction: MessageDirection.OUTBOUND },
        select: { id: true },
      });
      if (existing) continue; // never re-draft a lead that already has outreach

      const status =
        campaign.approvalMode === "APPROVAL"
          ? MessageStatus.PENDING_APPROVAL
          : MessageStatus.QUEUED;

      const message = await db.outreachMessage.create({
        data: {
          workspaceId,
          leadId: lead.id,
          campaignId: campaign.id,
          direction: MessageDirection.OUTBOUND,
          subject: draft.subject,
          body: draft.body,
          status,
          aiDraft: true,
        },
      });
      await db.lead.update({ where: { id: lead.id }, data: { status: "QUEUED" } });
      created.push({ leadId: lead.id, messageId: message.id });
    }
  }

  // Autopilot: fire the send queue immediately instead of waiting for the
  // cron. Every safety gate (daily cap, business hours, randomized pacing,
  // bounce guard) still applies — anything not sendable right now stays
  // queued for the next send window.
  if (created.length > 0 && campaign.approvalMode !== "APPROVAL") {
    try {
      // Time-boxed tightly: whatever doesn't fit stays queued for the next
      // run. Short enough to finish inside the calling route's budget.
      await processSendQueue(workspaceId, { deadlineMs: Date.now() + 25_000 });
    } catch (err) {
      console.warn("[outreach] autopilot send kick skipped:", err instanceof Error ? err.message : err);
    }
  }
  return created;
}

// ── Approval ──────────────────────────────────────────────────────────────────

export async function approveMessages(workspaceId: string, messageIds: string[]) {
  const result = await db.outreachMessage.updateMany({
    where: {
      id: { in: messageIds },
      workspaceId,
      direction: MessageDirection.OUTBOUND,
      status: MessageStatus.PENDING_APPROVAL,
    },
    data: { status: MessageStatus.QUEUED },
  });
  const messages = await db.outreachMessage.findMany({
    where: { id: { in: messageIds } },
    select: { leadId: true },
  });
  for (const m of messages) {
    if (m.leadId) {
      await db.lead.updateMany({ where: { id: m.leadId }, data: { status: "QUEUED" } });
    }
  }
  return result.count;
}

// ── Sending ───────────────────────────────────────────────────────────────────

export type SendSummary = {
  attempted: number;
  sent: number;
  skipped: number;
  failed: number;
  bounces: number;
  skippedReasons: Record<string, number>;
};

export async function processSendQueue(
  workspaceId: string,
  opts: { messageId?: string; perRunMax?: number; deadlineMs?: number } = {},
): Promise<SendSummary> {
  const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const summary: SendSummary = {
    attempted: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    bounces: 0,
    skippedReasons: {},
  };

  const where = {
    workspaceId,
    direction: MessageDirection.OUTBOUND,
    status: MessageStatus.QUEUED,
    ...(opts.messageId ? { id: opts.messageId } : {}),
  };
  const queuedRaw = await db.outreachMessage.findMany({
    where,
    include: { lead: true, mailbox: true, campaign: true },
    orderBy: { createdAt: "asc" },
    take: 60,
  });
  if (queuedRaw.length === 0) return summary;

  // Drafts may not have a mailbox assigned — route them through the first
  // active mailbox so nothing silently stalls.
  const activeMailbox = await db.mailbox.findFirst({
    where: { workspaceId, status: "ACTIVE" },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
  });
  const queued: typeof queuedRaw = [];
  for (const m of queuedRaw) {
    if (!m.mailbox && activeMailbox) {
      const patched = { ...m, mailbox: activeMailbox, mailboxId: activeMailbox.id };
      await db.outreachMessage.update({
        where: { id: m.id },
        data: { mailboxId: activeMailbox.id },
      });
      queued.push(patched);
    } else {
      queued.push(m);
    }
  }

  // Group by mailbox to respect per-mailbox caps and jitter.
  const byMailbox = new Map<string, typeof queued>();
  for (const m of queued) {
    if (!m.mailbox) continue;
    const list = byMailbox.get(m.mailbox.id) ?? [];
    list.push(m);
    byMailbox.set(m.mailbox.id, list);
  }

  for (const [mailboxId, messages] of byMailbox) {
    const mailbox = messages[0].mailbox!;
    const cfg = getSafetyConfig(ws, mailbox);
    // Per-run pacing budget: the spacing gate (60–150 min between sends)
    // would otherwise cap a 2-cron day at 2 sends. Each run may send up to
    // half the user's daily limit back-to-back with short randomized pauses;
    // the next cron tick handles the rest. Daily cap, business hours, and
    // the bounce guard still apply to EVERY send.
    const perRunMax = Math.max(
      1,
      Math.min(opts.perRunMax ?? Number.MAX_SAFE_INTEGER, Math.ceil(cfg.dailyLimit / 2)),
    );
    let sentThisRun = 0;
    // Tighter in-run pauses when the user runs a high daily limit, so the
    // run still fits inside the function time budget.
    const [jitterMinS, jitterMaxS] = perRunMax > 4 ? [4, 10] : [8, 20];

    for (let mi = 0; mi < messages.length; mi++) {
      const message = messages[mi];
      const lead = message.lead;
      const campaign = message.campaign;
      if (!lead || !campaign) {
        await db.outreachMessage.update({
          where: { id: message.id },
          data: { status: MessageStatus.FAILED, error: "Missing lead/campaign relation" },
        });
        summary.failed++;
        continue;
      }
      if (campaign.status !== CampaignStatus.ACTIVE) {
        summary.skipped++;
        summary.skippedReasons["Campaign not active"] = (summary.skippedReasons["Campaign not active"] ?? 0) + 1;
        continue;
      }
      // VALID sends; RISKY (role-based addresses like info@/hello@) also
      // sends — for small businesses a role address is often the ONLY way in.
      // MX records are already verified and the bounce guard stays armed.
      // Only INVALID/SUPPRESSED never send.
      const sendable = lead.verificationStatus === "VALID" || lead.verificationStatus === "RISKY";
      if (!sendable) {
        summary.skipped++;
        summary.skippedReasons[`Verification ${lead.verificationStatus}`] =
          (summary.skippedReasons[`Verification ${lead.verificationStatus}`] ?? 0) + 1;
        continue;
      }
      if (!lead.email) {
        summary.skipped++;
        summary.skippedReasons["No email address"] = (summary.skippedReasons["No email address"] ?? 0) + 1;
        continue;
      }

      if (sentThisRun >= perRunMax) {
        summary.skipped++;
        summary.skippedReasons["Per-run pacing — next run picks it up"] =
          (summary.skippedReasons["Per-run pacing — next run picks it up"] ?? 0) + 1;
        continue;
      }

      // Time budget: stop cleanly before the platform kills the function —
      // anything left simply stays queued for the next run.
      if (opts.deadlineMs && Date.now() > opts.deadlineMs) {
        summary.skipped++;
        summary.skippedReasons["Run time budget — next run picks it up"] =
          (summary.skippedReasons["Run time budget — next run picks it up"] ?? 0) + 1;
        continue;
      }

      const gate = await checkCanSendNow(
        await db.mailbox.findUniqueOrThrow({ where: { id: mailboxId } }),
        ws,
        // In-run sends skip the 60–150 min spacing gate (the run itself is
        // the spaced slot); everything else is still enforced.
        { ignoreSpacing: sentThisRun > 0 },
      );
      if (!gate.ok) {
        summary.skipped++;
        summary.skippedReasons[gate.reason ?? "Safety gate"] =
          (summary.skippedReasons[gate.reason ?? "Safety gate"] ?? 0) + 1;
        continue;
      }

      // Short randomized pause between in-run sends so they don't fire
      // in the same second — keeps the pattern human without stalling the day.
      if (sentThisRun > 0) {
        const { randInt, sleep } = await import("@/lib/utils");
        await sleep(randInt(jitterMinS, jitterMaxS) * 1000);
      }

      summary.attempted++;
      const ourMessageId = generateMessageId("out", mailbox.email.split("@")[1] ?? undefined);
      try {
        const transport = transportForProvider(mailbox.provider);
        const result = await transport.send(
          withMailboxConfig(
            {
              from: mailbox.email,
              to: lead.email,
              subject: message.subject ?? "(no subject)",
              text: message.body,
              html: emailBodyToHtml(message.body),
              messageId: ourMessageId,
              config: undefined,
            },
            mailbox,
          ),
        );

        await db.outreachMessage.update({
          where: { id: message.id },
          data: {
            status: MessageStatus.SENT,
            sentAt: new Date(),
            threadId: result.threadId ?? null,
            headers: JSON.stringify({ messageId: ourMessageId }),
            error: null,
          },
        });
        await db.lead.update({ where: { id: lead.id }, data: { status: "CONTACTED" } });
        await registerSend(mailboxId); // also schedules the next randomized send slot
        summary.sent++;
        sentThisRun++;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        if (isInvalidGrantError(errorMessage)) {
          // Dead Gmail refresh token — every remaining send through this
          // mailbox would fail identically. Flip it to ERROR (excluded from
          // future sends/polls until reconnect), leave this and all remaining
          // messages QUEUED so they send normally once the user reconnects,
          // and stop hammering Google for the rest of this run.
          await db.mailbox.update({ where: { id: mailboxId }, data: { status: "ERROR" } });
          const remaining = messages.length - mi;
          summary.skipped += remaining;
          summary.skippedReasons["Mailbox connection expired — reconnect in Settings"] =
            (summary.skippedReasons["Mailbox connection expired — reconnect in Settings"] ?? 0) +
            remaining;
          break;
        }
        await db.outreachMessage.update({
          where: { id: message.id },
          data: { status: MessageStatus.FAILED, error: errorMessage.slice(0, 500) },
        });
        summary.failed++;
        if (isHardBounce(errorMessage)) {
          summary.bounces++;
          await registerBounce({
            workspaceId,
            mailboxId,
            leadId: lead.id,
            email: lead.email,
            domain: lead.domain,
            reason: `Hard bounce on first send: ${errorMessage.slice(0, 120)}`,
          });
        }
      }
    }
  }

  return summary;
}
