import { apiError, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { draftForLeads, approveMessages, processSendQueue } from "@/lib/pipeline/outreach";
import { ensureDefaultWorkspace } from "@/lib/workspace";

/** Long-running pipeline route — allow up to 60s on Vercel. */
export const maxDuration = 60;

type Body = { action?: "draft" | "approve" | "approve_send" | "discard" | "delete" };

/** Per-lead row actions from the Leads & Approval Queue. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const ws = await ensureDefaultWorkspace();
    const body = await readJson<Body>(req);
    const lead = await db.lead.findFirst({ where: { id: params.id, workspaceId: ws.id } });
    if (!lead) throw new Error("Lead not found");

    switch (body.action) {
      case "draft": {
        if (!lead.campaignId) throw new Error("Lead has no campaign");
        if (["INVALID", "SUPPRESSED"].includes(lead.verificationStatus)) {
          throw new Error(`Cannot draft — verification is ${lead.verificationStatus.toLowerCase()}`);
        }
        const created = await draftForLeads(ws.id, lead.campaignId, [lead.id]);
        if (created.length === 0) throw new Error("Draft not created (lead may already have outreach)");
        return ok({ message: "AI draft created", leadId: lead.id });
      }
      case "approve":
      case "approve_send": {
        const message = await db.outreachMessage.findFirst({
          where: { leadId: lead.id, direction: "OUTBOUND", status: "PENDING_APPROVAL" },
          orderBy: { createdAt: "desc" },
        });
        if (!message) throw new Error("No pending draft to approve");
        await approveMessages(ws.id, [message.id]);
        let sendSummary = null;
        if (body.action === "approve_send") {
          sendSummary = await processSendQueue(ws.id, { messageId: message.id });
        }
        return ok({ message: body.action === "approve_send" ? "Approved and sent" : "Approved and queued", sendSummary });
      }
      case "discard": {
        await db.lead.update({ where: { id: lead.id }, data: { status: "DISCARDED" } });
        return ok({ message: "Lead discarded" });
      }
      case "delete": {
        // Permanent removal — the lead, its outreach thread, and its alerts.
        await db.$transaction([
          db.leadReplyAlert.deleteMany({ where: { leadId: lead.id, workspaceId: ws.id } }),
          db.outreachMessage.deleteMany({ where: { leadId: lead.id, workspaceId: ws.id } }),
          db.lead.delete({ where: { id: lead.id } }),
        ]);
        return ok({ message: "Lead permanently deleted" });
      }
      default:
        throw new Error("Unknown action");
    }
  } catch (err) {
    return apiError(err);
  }
}
