/**
 * gdeck background worker.
 *
 *   npm run worker
 *
 * Runs the full pipeline on a cron interval (WORKER_INTERVAL_MINUTES, default 5):
 *   1. inbox reply polling   → classify + instant owner alerts
 *   2. send queue processing → safety gates, caps, jitter
 *   3. auto-drafting         → verified leads get AI-drafted emails
 *   4. discovery refresh     → re-run search for active campaigns
 *
 * Works locally and on a single VPS/Railway/Render container.
 */
import "dotenv/config";
import cron from "node-cron";
import { env } from "../lib/env";
import { db } from "../lib/db";
import { listWorkspaceIds } from "../lib/workspace";
import { pollWorkspaceInbox } from "../lib/inbox/poller";
import { processSendQueue } from "../lib/pipeline/outreach";
import { draftForLeads } from "../lib/pipeline/outreach";
import { runDiscovery } from "../lib/pipeline/discovery";
import { startOfLocalDay } from "../lib/utils";

let running = false;

async function resetDailyCounters(workspaceId: string) {
  const today = startOfLocalDay();
  const mailboxes = await db.mailbox.findMany({ where: { workspaceId } });
  for (const mailbox of mailboxes) {
    if (mailbox.sentTodayDate && mailbox.sentTodayDate.getTime() === today.getTime()) continue;
    if (mailbox.sentToday === 0 && mailbox.sentTodayDate) continue;
    await db.mailbox.update({
      where: { id: mailbox.id },
      data: { sentToday: 0, sentTodayDate: today },
    });
    console.log(`[worker] reset daily counter for ${mailbox.email}`);
  }
}

async function runWorkspaceCycle(workspaceId: string) {
  const ws = { id: workspaceId };
  await resetDailyCounters(ws.id);

    // 1. Poll inboxes for replies → classify → alerts
    const poll = await pollWorkspaceInbox(ws.id);
    if (poll.mailboxesPolled > 0 || poll.errors.length > 0) {
      console.log(
        `[worker] inbox poll: ${poll.mailboxesPolled} mailbox(es), ${poll.repliesFound} reply(ies), ${poll.matched} matched${poll.errors.length ? `, errors: ${poll.errors.join("; ")}` : ""}`,
      );
    }

    // 2. Process the approved send queue (caps/hours/jitter enforced inside)
    const send = await processSendQueue(ws.id);
    if (send.attempted > 0 || send.skipped > 0) {
      console.log(
        `[worker] send queue: ${send.sent} sent, ${send.skipped} skipped, ${send.failed} failed, ${send.bounces} bounce(s)`,
      );
    }

    // 3. Auto-draft emails for verified leads without outreach (max 5/cycle)
    const draftable = await db.lead.findMany({
      where: {
        workspaceId: ws.id,
        status: "VERIFIED",
        verificationStatus: "VALID",
        messages: { none: {} },
      },
      take: 5,
      select: { id: true, campaignId: true },
    });
    if (draftable.length > 0) {
      const campaignId = draftable[0].campaignId;
      if (campaignId) {
        const drafted = await draftForLeads(ws.id, campaignId, draftable.map((l) => l.id));
        console.log(`[worker] auto-drafted ${drafted.length} email(s)`);
      }
    }

    // 4. Discovery refresh for active campaigns (stale > 6h)
    const staleCampaigns = await db.campaign.findMany({
      where: {
        workspaceId: ws.id,
        status: "ACTIVE",
        OR: [{ lastDiscoveryAt: null }, { lastDiscoveryAt: { lt: new Date(Date.now() - 6 * 3600_000) } }],
      },
      take: 1,
    });
    for (const campaign of staleCampaigns) {
      try {
        const summary = await runDiscovery(ws.id, campaign.id);
        console.log(
          `[worker] discovery for "${campaign.businessName}": ${summary.qualified} qualified, ${summary.verified} verified, ${summary.drafted} drafted (${summary.provider})`,
        );
      } catch (err) {
        console.warn(`[worker] discovery failed for campaign ${campaign.id}:`, err);
      }
    }

  console.log(`[worker] workspace ${workspaceId} cycle done`);
}

async function runCycle() {
  if (running) {
    console.log("[worker] previous cycle still running — skipping");
    return;
  }
  running = true;
  const startedAt = Date.now();
  try {
    const ids = await listWorkspaceIds();
    for (const id of ids) {
      try {
        await runWorkspaceCycle(id);
      } catch (err) {
        console.error(`[worker] cycle error for workspace ${id}:`, err);
      }
    }
    console.log(
      `[worker] cycle complete across ${ids.length} workspace(s) in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`,
    );
  } catch (err) {
    console.error("[worker] cycle error:", err);
  } finally {
    running = false;
  }
}

async function main() {
  console.log(`gdeck worker starting (interval: every ${env.workerIntervalMinutes} min)`);
  cron.schedule(`*/${env.workerIntervalMinutes} * * * *`, runCycle);

  // Run one cycle immediately at startup
  void runCycle();

  const shutdown = async () => {
    console.log("\n[worker] shutting down…");
    await db.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[worker] fatal:", err);
  process.exit(1);
});
