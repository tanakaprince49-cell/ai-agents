import { apiError, assertCronAccess, ok, unauthorized } from "@/lib/api";
import { processSendQueue } from "@/lib/pipeline/outreach";
import { ensureDefaultWorkspace } from "@/lib/workspace";

/** Long-running pipeline route — allow up to 60s on Vercel. */
export const maxDuration = 60;

async function run() {
  const ws = await ensureDefaultWorkspace();
  const summary = await processSendQueue(ws.id);
  return ok({ summary });
}

/** Process the approved send queue (also invoked by the worker on a cron). */
export async function POST() {
  try {
    return await run();
  } catch (err) {
    return apiError(err);
  }
}

/** Vercel Cron entrypoint — Vercel attaches "Authorization: Bearer CRON_SECRET". */
export async function GET(req: Request) {
  if (!assertCronAccess(req)) return unauthorized();
  try {
    return await run();
  } catch (err) {
    return apiError(err);
  }
}
