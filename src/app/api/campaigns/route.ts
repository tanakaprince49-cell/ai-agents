export const dynamic = "force-dynamic";

import { apiError, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { ensureDefaultWorkspace } from "@/lib/workspace";

type Body = {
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
  approvalMode?: "APPROVAL" | "AUTOPILOT";
};

export async function GET() {
  try {
    const ws = await ensureDefaultWorkspace();
    const campaigns = await db.campaign.findMany({
      where: { workspaceId: ws.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    return ok({ campaigns });
  } catch (err) {
    return apiError(err);
  }
}

/** Finalize onboarding: persist the campaign (activates the pipeline). */
export async function POST(req: Request) {
  try {
    const ws = await ensureDefaultWorkspace();
    const body = await readJson<Body>(req);

    if (!body.businessName || !body.offerSummary) {
      throw new Error("businessName and offerSummary are required");
    }

    const campaign = await db.campaign.create({
      data: {
        workspaceId: ws.id,
        businessName: body.businessName,
        websiteUrl: body.websiteUrl ?? null,
        location: body.location ?? null,
        niche: body.niche ?? null,
        offerSummary: body.offerSummary,
        valueProposition: body.valueProposition ?? null,
        icp: JSON.stringify(body.icp ?? {}),
        searchQueries: JSON.stringify((body.searchQueries ?? []).slice(0, 10)),
        senderName: body.senderName ?? "Founder",
        senderCompany: body.senderCompany ?? ws.name,
        approvalMode: body.approvalMode === "AUTOPILOT" ? "AUTOPILOT" : "APPROVAL",
        status: "ACTIVE",
      },
    });
    return ok({ campaign });
  } catch (err) {
    return apiError(err);
  }
}
