import { apiError, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { ensureDefaultWorkspace } from "@/lib/workspace";

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const ws = await ensureDefaultWorkspace();
    const alert = await db.leadReplyAlert.findFirst({ where: { id: params.id, workspaceId: ws.id } });
    if (!alert) throw new Error("Alert not found");
    const updated = await db.leadReplyAlert.update({
      where: { id: alert.id },
      data: { acknowledgedAt: new Date() },
    });
    return ok({ alert: updated });
  } catch (err) {
    return apiError(err);
  }
}
