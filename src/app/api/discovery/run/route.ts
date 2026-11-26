import { apiError, ok, readJson } from "@/lib/api";
import { runDiscovery } from "@/lib/pipeline/discovery";
import { ensureDefaultWorkspace } from "@/lib/workspace";

/** "Run Discovery Now" — full Stage 1 + Stage 2 pipeline. */
export async function POST(req: Request) {
  try {
    const ws = await ensureDefaultWorkspace();
    const body = await readJson<{ campaignId?: string }>(req);
    const summary = await runDiscovery(ws.id, body.campaignId);
    return ok({ summary });
  } catch (err) {
    return apiError(err);
  }
}
