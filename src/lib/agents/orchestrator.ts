import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { MessageDirection, MessageStatus } from "@/lib/enums";
import { getWorkspaceSettings } from "@/lib/workspace";
import { startOfLocalDay } from "@/lib/utils";
import { recordAgentRun } from "@/lib/agents/run-log";

/**
 * Orchestrator agent — the team's daily planner and reporter.
 * Fully deterministic (no AI quota burned): it reads live pipeline state
 * and writes the morning plan + evening summary shown on the dashboard.
 */
export async function runMorningPlan(workspaceId: string) {
  const [campaign, mailboxes, ws] = await Promise.all([
    db.campaign.findFirst({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      select: { businessName: true, status: true, approvalMode: true },
    }),
    db.mailbox.findMany({ where: { workspaceId, status: "ACTIVE" } }),
    db.workspace.findUniqueOrThrow({ where: { id: workspaceId } }),
  ]);
  const settings = getWorkspaceSettings(ws);
  const competitors = settings.competitors ?? [];
  const cap = mailboxes.reduce(
    (acc, m) => acc + Math.min(m.dailyLimit, env.maxMailboxDailyLimit),
    0,
  );
  const autopilot = campaign?.approvalMode === "AUTOPILOT";

  const actions: string[] = [];
  if (!campaign) {
    actions.push("Finish campaign setup — the pipeline activates once a campaign exists.");
  } else if (autopilot) {
    actions.push(`Scan the web for fresh prospects for ${campaign.businessName}.`);
  } else {
    actions.push(
      `Review mode is on — new prospects for ${campaign.businessName} wait for your approval.`,
    );
  }
  actions.push(
    cap > 0
      ? `Draft and send up to ${cap} email${cap === 1 ? "" : "s"} today, spaced through business hours.`
      : "Connect a sending mailbox in Settings to unlock outreach.",
  );
  actions.push(
    competitors.length > 0
      ? `Refresh intel on ${competitors.length} tracked competitor${competitors.length === 1 ? "" : "s"}.`
      : "Add competitor names in Settings to start daily intel.",
  );
  actions.push("Watch connected inboxes and flag interested buyers the moment they reply.");

  const summary = !campaign
    ? "Morning plan: finish campaign setup to activate the pipeline."
    : `Morning plan: ${autopilot ? "auto-scan for new prospects" : "review-first mode (you approve drafts)"}, send up to ${cap} email${cap === 1 ? "" : "s"}, refresh ${competitors.length} competitor${competitors.length === 1 ? "" : "s"}.`;

  await recordAgentRun(workspaceId, {
    agent: "ORCHESTRATOR",
    kind: "morning_plan",
    status: "OK",
    summary,
    data: { actions },
  });
  return { summary, actions };
}

export async function runEveningSummary(workspaceId: string) {
  const dayStart = startOfLocalDay();
  const [found, sent, replies, hotOpen] = await Promise.all([
    db.lead.count({ where: { workspaceId, createdAt: { gte: dayStart } } }),
    db.outreachMessage.count({
      where: {
        workspaceId,
        direction: MessageDirection.OUTBOUND,
        status: MessageStatus.SENT,
        sentAt: { gte: dayStart },
      },
    }),
    db.outreachMessage.count({
      where: {
        workspaceId,
        direction: MessageDirection.INBOUND,
        createdAt: { gte: dayStart },
      },
    }),
    db.leadReplyAlert.count({ where: { workspaceId, acknowledgedAt: null } }),
  ]);

  const summary =
    `Today: ${found} new prospect${found === 1 ? "" : "s"} found, ` +
    `${sent} email${sent === 1 ? "" : "s"} sent, ` +
    `${replies} ${replies === 1 ? "reply" : "replies"} received` +
    (hotOpen > 0
      ? ` — ${hotOpen} interested buyer${hotOpen === 1 ? "" : "s"} waiting for you.`
      : ".");

  await recordAgentRun(workspaceId, {
    agent: "ORCHESTRATOR",
    kind: "evening_summary",
    status: "OK",
    summary,
    data: { found, sent, replies, hotOpen },
  });
  return { summary };
}
