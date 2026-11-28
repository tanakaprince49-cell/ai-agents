import { apiError, assertCronAccess, ok, unauthorized } from "@/lib/api";
import { pollWorkspaceInbox } from "@/lib/inbox/poller";
import { ensureDefaultWorkspace, listWorkspaceIds } from "@/lib/workspace";

/** Long-running pipeline route — allow up to 60s on Vercel. */
export const maxDuration = 60;

async function run() {
  const ws = await ensureDefaultWorkspace();
  const result = await pollWorkspaceInbox(ws.id);
  return ok({ result });
}

export async function POST() {
  try {
    return await run();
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
        results.push({ workspaceId: id, result: await pollWorkspaceInbox(id) });
      } catch (err) {
        results.push({ workspaceId: id, error: err instanceof Error ? err.message : String(err) });
      }
    }
    return ok({ results });
  } catch (err) {
    return apiError(err);
  }
}
