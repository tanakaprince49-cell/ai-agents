import { apiError, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { ensureDefaultWorkspace } from "@/lib/workspace";

type Body = {
  status?: "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED";
  approvalMode?: "APPROVAL" | "AUTOPILOT";
  businessName?: string;
  websiteUrl?: string;
  location?: string;
  niche?: string;
  offerSummary?: string;
  valueProposition?: string;
  icp?: Record<string, unknown>;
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
    if (body.businessName !== undefined && !body.businessName.trim()) {
      throw new Error("Business name cannot be empty");
    }
    if (body.offerSummary !== undefined && !body.offerSummary.trim()) {
      throw new Error("Offer summary cannot be empty — the AI needs it to write outreach");
    }

    const updated = await db.campaign.update({
      where: { id: campaign.id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.approvalMode ? { approvalMode: body.approvalMode } : {}),
        ...(body.businessName !== undefined ? { businessName: body.businessName.trim().slice(0, 120) } : {}),
        ...(body.websiteUrl !== undefined ? { websiteUrl: body.websiteUrl.trim().slice(0, 200) || null } : {}),
        ...(body.location !== undefined ? { location: body.location.trim().slice(0, 120) || null } : {}),
        ...(body.niche !== undefined ? { niche: body.niche.trim().slice(0, 120) || null } : {}),
        ...(body.offerSummary !== undefined ? { offerSummary: body.offerSummary.trim().slice(0, 2000) } : {}),
        ...(body.valueProposition !== undefined ? { valueProposition: body.valueProposition.trim().slice(0, 1000) || null } : {}),
        ...(body.icp !== undefined ? { icp: JSON.stringify(body.icp ?? {}) } : {}),
        ...(body.searchQueries
          ? { searchQueries: JSON.stringify(body.searchQueries.map((q) => String(q).trim()).filter(Boolean).slice(0, 10)) }
          : {}),
        ...(body.senderName !== undefined ? { senderName: body.senderName.trim().slice(0, 80) || "Founder" } : {}),
        ...(body.senderCompany !== undefined ? { senderCompany: body.senderCompany.trim().slice(0, 120) || null } : {}),
      },
    });
    return ok({ campaign: updated });
  } catch (err) {
    return apiError(err);
  }
}

/** Delete a campaign AND its entire pipeline: its prospects, their outreach
 *  messages, and any reply alerts — all scoped to the owning workspace. */
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const ws = await ensureDefaultWorkspace();
    const campaign = await db.campaign.findFirst({
      where: { id: params.id, workspaceId: ws.id },
      select: { id: true, businessName: true },
    });
    if (!campaign) throw new Error("Campaign not found");

    const leadIds = (
      await db.lead.findMany({
        where: { campaignId: campaign.id, workspaceId: ws.id },
        select: { id: true },
      })
    ).map((l) => l.id);

    const [alerts, messages, leads] = await db.$transaction([
      db.leadReplyAlert.deleteMany({
        where: { workspaceId: ws.id, leadId: { in: leadIds } },
      }),
      db.outreachMessage.deleteMany({
        where: { workspaceId: ws.id, campaignId: campaign.id },
      }),
      db.lead.deleteMany({
        where: { workspaceId: ws.id, campaignId: campaign.id },
      }),
      db.campaign.delete({ where: { id: campaign.id } }),
    ]);

    return ok({
      message: `Campaign "${campaign.businessName}" deleted with ${leads.count} prospect${leads.count === 1 ? "" : "s"}, ${messages.count} message${messages.count === 1 ? "" : "s"}, ${alerts.count} alert${alerts.count === 1 ? "" : "s"}.`,
    });
  } catch (err) {
    return apiError(err);
  }
}
