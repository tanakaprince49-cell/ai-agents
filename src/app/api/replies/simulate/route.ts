import { apiError, ok, readJson } from "@/lib/api";
import { simulatePositiveReply } from "@/lib/pipeline/replies";
import { ensureDefaultWorkspace } from "@/lib/workspace";

/** Demo Mode: fabricate a positive reply and run the full Stage 4 pipeline. */
export async function POST(req: Request) {
  try {
    const ws = await ensureDefaultWorkspace();
    if (process.env.DEMO_MODE === "false") {
      throw new Error("Simulation is only available in DEMO_MODE");
    }
    const body = await readJson<{ leadId?: string }>(req);
    const result = await simulatePositiveReply(ws.id, body.leadId);
    return ok({
      lead: { id: result.lead.id, companyName: result.lead.companyName, email: result.lead.email },
      classification: result.classification,
      alertId: result.alert?.id ?? null,
    });
  } catch (err) {
    return apiError(err);
  }
}
