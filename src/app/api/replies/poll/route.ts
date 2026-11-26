import { apiError, ok } from "@/lib/api";
import { pollWorkspaceInbox } from "@/lib/inbox/poller";
import { ensureDefaultWorkspace } from "@/lib/workspace";

export async function POST() {
  try {
    const ws = await ensureDefaultWorkspace();
    const result = await pollWorkspaceInbox(ws.id);
    return ok({ result });
  } catch (err) {
    return apiError(err);
  }
}
