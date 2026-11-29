import { apiError, assertCronAccess, ok, unauthorized } from "@/lib/api";
import { pollWorkspaceInbox } from "@/lib/inbox/poller";
import { processSendQueue } from "@/lib/pipeline/outreach";
import { listWorkspaceIds } from "@/lib/workspace";

/** Long-running pipeline route — allow up to 60s on Vercel. */
export const maxDuration = 60;

/**
 * Afternoon tick (once daily, Vercel Hobby-safe): send anything still queued
 * inside the safety gates and poll inboxes for replies again, so replies that
 * arrived during the business day are caught the same day.
 */
export async function GET(req: Request) {
  if (!assertCronAccess(req)) return unauthorized();
  try {
    const ids = await listWorkspaceIds();
    const results = [];
    for (const id of ids) {
      const [sends, replies] = await Promise.allSettled([
        processSendQueue(id),
        pollWorkspaceInbox(id),
      ]);
      results.push({
        workspaceId: id,
        sends: sends.status === "fulfilled" ? sends.value : String(sends.reason),
        replies: replies.status === "fulfilled" ? replies.value : String(replies.reason),
      });
    }
    return ok({ results });
  } catch (err) {
    return apiError(err);
  }
}
