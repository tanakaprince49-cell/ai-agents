import { apiError, assertCronAccess, ok, unauthorized } from "@/lib/api";
import { runEmailOutreachAgent } from "@/lib/agents/email-outreach";
import { runEveningSummary } from "@/lib/agents/orchestrator";
import { listWorkspaceIds } from "@/lib/workspace";

/** Long-running pipeline route — allow up to 60s on Vercel. */
export const maxDuration = 60;

/**
 * Evening tick (once daily, Vercel Hobby-safe):
 *   1. Email Outreach sends anything still queued inside the safety gates
 *      and polls inboxes once more, so same-day replies are caught
 *   2. Orchestrator writes the evening summary for the dashboard
 */
export async function GET(req: Request) {
  if (!assertCronAccess(req)) return unauthorized();
  // Hard stop for the send loop so a big queue can never blow the 60s
  // function budget — leftovers stay queued for the next run.
  const deadlineMs = Date.now() + 52_000;
  try {
    const ids = await listWorkspaceIds();
    const results = [];
    for (const id of ids) {
      const r: Record<string, unknown> = { workspaceId: id };
      try {
        const o = await runEmailOutreachAgent(id, { withDiscovery: false, deadlineMs });
        const summary = await runEveningSummary(id);
        r.outreach = { sent: o.sends?.sent ?? 0, replies: o.replies?.matched ?? 0 };
        r.summary = summary.summary;
      } catch (err) {
        r.error = err instanceof Error ? err.message : String(err);
      }
      results.push(r);
    }
    return ok({ results });
  } catch (err) {
    return apiError(err);
  }
}
