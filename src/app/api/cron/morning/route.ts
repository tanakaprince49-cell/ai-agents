import { apiError, assertCronAccess, ok, unauthorized } from "@/lib/api";
import { runCompetitorResearch } from "@/lib/agents/competitor-research";
import { runEmailOutreachAgent } from "@/lib/agents/email-outreach";
import { runMorningPlan } from "@/lib/agents/orchestrator";
import { listWorkspaceIds } from "@/lib/workspace";

/** Long-running pipeline route — allow up to 60s on Vercel. */
export const maxDuration = 60;

/**
 * Morning tick (once daily, Vercel Hobby-safe) — the agent team starts the day:
 *   1. Orchestrator writes the morning plan
 *   2. Competitor Research refreshes intel on tracked competitors
 *   3. Email Outreach scans for fresh prospects (Full Auto campaigns only),
 *      sends queued mail inside the safety gates, and ingests replies
 * Agents run sequentially per workspace so the shared run log stays consistent.
 */
export async function GET(req: Request) {
  if (!assertCronAccess(req)) return unauthorized();
  // Hard stop for the send loop: the morning route also runs the planner and
  // competitor scan first, so outreach gets whatever is left of the 60s
  // function budget minus a safety margin.
  const deadlineMs = Date.now() + 52_000;
  try {
    const ids = await listWorkspaceIds();
    const results = [];
    for (const id of ids) {
      const r: Record<string, unknown> = { workspaceId: id };
      try {
        // Sequential on purpose: agents share the workspace run log.
        const plan = await runMorningPlan(id);
        const competitors = await runCompetitorResearch(id);
        const outreach = await runEmailOutreachAgent(id, { withDiscovery: true, deadlineMs });
        r.plan = plan.summary;
        r.competitorsTracked = competitors.tracked;
        r.outreach = {
          sent: outreach.sends?.sent ?? 0,
          replies: outreach.replies?.matched ?? 0,
        };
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
