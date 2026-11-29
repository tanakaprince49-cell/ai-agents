import { apiError, assertCronAccess, ok, readJson, unauthorized } from "@/lib/api";
import { runDiscovery } from "@/lib/pipeline/discovery";
import { ensureDefaultWorkspace, listWorkspaceIds } from "@/lib/workspace";
import { db } from "@/lib/db";

/** Long-running pipeline route — allow up to 60s on Vercel. */
export const maxDuration = 60;

async function run(campaignId?: string) {
  const ws = await ensureDefaultWorkspace();
  const summary = await runDiscovery(ws.id, campaignId);
  return ok({ summary });
}

/** "Run Discovery Now" — full Stage 1 + Stage 2 pipeline. */
export async function POST(req: Request) {
  try {
    const body = await readJson<{ campaignId?: string }>(req);
    return await run(body.campaignId);
  } catch (err) {
    return apiError(err);
  }
}

/** Vercel Cron entrypoint — the Full Auto daily scan. Runs outside any user
 *  session. Only campaigns in AUTOPILOT mode are scanned; Review-first
 *  campaigns are left untouched (their owners run discovery by hand). The
 *  cascade handles the rest: verify -> score -> draft -> queued send. */
export async function GET(req: Request) {
  if (!assertCronAccess(req)) return unauthorized();
  try {
    const ids = await listWorkspaceIds();
    const results = [];
    for (const id of ids) {
      try {
        const campaign = await db.campaign.findFirst({
          where: {
            workspaceId: id,
            status: { in: ["ACTIVE", "DRAFT"] },
            approvalMode: "AUTOPILOT",
          },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        });
        if (!campaign) {
          results.push({ workspaceId: id, skipped: "campaign is not in Full Auto" });
          continue;
        }
        results.push({ workspaceId: id, summary: await runDiscovery(id, campaign.id) });
      } catch (err) {
        results.push({ workspaceId: id, error: err instanceof Error ? err.message : String(err) });
      }
    }
    return ok({ results });
  } catch (err) {
    return apiError(err);
  }
}
