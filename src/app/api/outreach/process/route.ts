import { apiError, ok } from "@/lib/api";
import { processSendQueue } from "@/lib/pipeline/outreach";
import { ensureDefaultWorkspace } from "@/lib/workspace";

/** Process the approved send queue (also invoked by the worker on a cron). */
export async function POST() {
  try {
    const ws = await ensureDefaultWorkspace();
    const summary = await processSendQueue(ws.id);
    return ok({ summary });
  } catch (err) {
    return apiError(err);
  }
}
