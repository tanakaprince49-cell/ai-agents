import { apiError, assertCronAccess, ok, unauthorized } from "@/lib/api";
import { db } from "@/lib/db";
import { pollWorkspaceInbox } from "@/lib/inbox/poller";
import { runDiscovery } from "@/lib/pipeline/discovery";
import { processSendQueue } from "@/lib/pipeline/outreach";
import { listWorkspaceIds } from "@/lib/workspace";

/** Long-running pipeline route — allow up to 60s on Vercel. */
export const maxDuration = 60;

/**
 * Morning tick (once daily, Vercel Hobby-safe):
 *   1. Full Auto campaigns scan for fresh prospects (verify -> score ->
 *      draft -> queue; the draft step already kicks the send queue)
 *   2. Send queue processes anything pending inside the safety gates
 *   3. Inboxes are polled for replies
 * Review-first campaigns are never touched by the scan.
 */
export async function GET(req: Request) {
  if (!assertCronAccess(req)) return unauthorized();
  try {
    const ids = await listWorkspaceIds();
    const results = [];
    for (const id of ids) {
      const r: Record<string, unknown> = { workspaceId: id };
      const campaign = await db.campaign.findFirst({
        where: { workspaceId: id, status: { in: ["ACTIVE", "DRAFT"] }, approvalMode: "AUTOPILOT" },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      const [discovery, sends, replies] = await Promise.allSettled([
        campaign
          ? runDiscovery(id, campaign.id)
          : Promise.resolve("skipped — campaign is in Review mode"),
        processSendQueue(id),
        pollWorkspaceInbox(id),
      ]);
      r.discovery = discovery.status === "fulfilled" ? discovery.value : String(discovery.reason);
      r.sends = sends.status === "fulfilled" ? sends.value : String(sends.reason);
      r.replies = replies.status === "fulfilled" ? replies.value : String(replies.reason);
      results.push(r);
    }
    return ok({ results });
  } catch (err) {
    return apiError(err);
  }
}
