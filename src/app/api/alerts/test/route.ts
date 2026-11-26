import { apiError, ok } from "@/lib/api";
import { dispatchTestAlert } from "@/lib/alerts/dispatcher";
import { ensureDefaultWorkspace } from "@/lib/workspace";

export async function POST() {
  try {
    const ws = await ensureDefaultWorkspace();
    const results = await dispatchTestAlert(ws.id);
    return ok({ results });
  } catch (err) {
    return apiError(err);
  }
}
