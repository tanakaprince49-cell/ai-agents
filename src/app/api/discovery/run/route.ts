import { apiError, assertCronAccess, ok, readJson, unauthorized } from "@/lib/api";
import { runDiscovery } from "@/lib/pipeline/discovery";
import { ensureDefaultWorkspace, listWorkspaceIds } from "@/lib/workspace";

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

/** Vercel Cron entrypoint — Vercel attaches "Authorization: Bearer CRON_SECRET".
 *  Runs outside any user session, so it processes every workspace. */
export async function GET(req: Request) {
  if (!assertCronAccess(req)) return unauthorized();
  try {
    const ids = await listWorkspaceIds();
    const results = [];
    for (const id of ids) {
      try {
        results.push({ workspaceId: id, summary: await runDiscovery(id) });
      } catch (err) {
        results.push({ workspaceId: id, error: err instanceof Error ? err.message : String(err) });
      }
    }
    return ok({ results });
  } catch (err) {
    return apiError(err);
  }
}
