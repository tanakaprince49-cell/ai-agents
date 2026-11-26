import { apiError, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { ensureDefaultWorkspace } from "@/lib/workspace";

type Body = {
  status?: "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED";
  approvalMode?: "APPROVAL" | "AUTOPILOT";
  searchQueries?: string[];
  senderName?: string;
  senderCompany?: string;
  dailyLimit?: number;
};

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const ws = await ensureDefaultWorkspace();
    const body = await readJson<Body>(req);

    const campaign = await db.campaign.findFirst({ where: { id: params.id, workspaceId: ws.id } });
    if (!campaign) throw new Error("Campaign not found");

    const updated = await db.campaign.update({
      where: { id: campaign.id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.approvalMode ? { approvalMode: body.approvalMode } : {}),
        ...(body.searchQueries ? { searchQueries: JSON.stringify(body.searchQueries.slice(0, 10)) } : {}),
        ...(body.senderName ? { senderName: body.senderName } : {}),
        ...(body.senderCompany ? { senderCompany: body.senderCompany } : {}),
      },
    });
    return ok({ campaign: updated });
  } catch (err) {
    return apiError(err);
  }
}
