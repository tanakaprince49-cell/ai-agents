import { db } from "@/lib/db";
import { pollWorkspaceInbox } from "@/lib/inbox/poller";
import { runDiscovery } from "@/lib/pipeline/discovery";
import { processSendQueue } from "@/lib/pipeline/outreach";
import { recordAgentRun } from "@/lib/agents/run-log";
import { getWorkspaceSettings } from "@/lib/workspace";

/**
 * Email Outreach agent — the pipeline worker. With `withDiscovery` (morning
 * run) it scans for fresh prospects first — Full Auto campaigns only — then
 * processes the send queue inside the safety gates (the user's daily limit,
 * business hours, bounce guard) and ingests any new replies.
 */
export async function runEmailOutreachAgent(
  workspaceId: string,
  opts: { withDiscovery: boolean; perRunMax?: number; deadlineMs?: number },
) {
  // All Full Auto campaigns for this workspace. With several campaigns the
  // morning scan rotates through them one per day (round-robin cursor) so
  // Serper credit usage stays flat at 3/morning regardless of campaign count.
  let campaign: { id: string } | null = null;
  if (opts.withDiscovery) {
    const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
    const settings = getWorkspaceSettings(ws);
    const active = await db.campaign.findMany({
      where: {
        workspaceId,
        status: { in: ["ACTIVE", "DRAFT"] },
        approvalMode: "AUTOPILOT",
      },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    if (active.length > 0) {
      const cursor = (settings.campaignScanCursor ?? 0) % active.length;
      campaign = active[cursor];
      const nextCursor = (cursor + 1) % active.length;
      if (nextCursor !== settings.campaignScanCursor) {
        await db.workspace.update({
          where: { id: workspaceId },
          data: { settings: JSON.stringify({ ...settings, campaignScanCursor: nextCursor }) },
        });
      }
    }
  }

  // Sequential on purpose: discovery's autopilot kick already sends fresh
  // drafts — running the send queue at the same time risks two senders
  // grabbing the same queued message (duplicate emails). Discovery first,
  // then the sweeper drains whatever is left, plus the reply poll.
  const discoverySettled = await Promise.allSettled([
    campaign ? runDiscovery(workspaceId, campaign.id) : Promise.resolve(null),
  ]);
  const [sends, replies] = await Promise.allSettled([
    processSendQueue(workspaceId, { perRunMax: opts.perRunMax, deadlineMs: opts.deadlineMs }),
    pollWorkspaceInbox(workspaceId),
  ]);
  const discovery = discoverySettled[0];

  const d = discovery.status === "fulfilled" ? discovery.value : null;
  const s = sends.status === "fulfilled" ? sends.value : null;
  const r = replies.status === "fulfilled" ? replies.value : null;
  const errors = [discovery, sends, replies]
    .filter((x): x is PromiseRejectedResult => x.status === "rejected")
    .map((x) => String(x.reason instanceof Error ? x.reason.message : x.reason).slice(0, 200));

  const parts: string[] = [];
  if (opts.withDiscovery) {
    parts.push(
      d
        ? `scan found ${d.qualified} new prospect${d.qualified === 1 ? "" : "s"}`
        : campaign
          ? "prospect scan failed"
          : "scan skipped — campaign is in Review mode",
    );
  }
  if (s) parts.push(`${s.sent} email${s.sent === 1 ? "" : "s"} sent`);
  if (r) parts.push(`${r.matched} ${r.matched === 1 ? "reply" : "replies"} ingested`);

  await recordAgentRun(workspaceId, {
    agent: "EMAIL_OUTREACH",
    kind: opts.withDiscovery ? "morning_pipeline" : "evening_pipeline",
    status: errors.length >= 2 ? "ERROR" : "OK",
    summary: parts.length > 0 ? parts.join(" · ") : "Nothing to do right now.",
    data: {
      discovery: d,
      sends: s,
      replies: r,
      ...(errors.length > 0 ? { errors } : {}),
    },
  });
  return { discovery: d, sends: s, replies: r, errors };
}
