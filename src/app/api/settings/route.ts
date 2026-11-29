export const dynamic = "force-dynamic";

import { apiError, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { getSettingsPageData } from "@/lib/queries";
import { ensureDefaultWorkspace, getWorkspaceSettings, type AlertChannels } from "@/lib/workspace";

export async function GET() {
  try {
    const ws = await ensureDefaultWorkspace();
    const data = await getSettingsPageData(ws.id);
    return ok(data);
  } catch (err) {
    return apiError(err);
  }
}

type Body = {
  alertChannels?: AlertChannels;
  safety?: {
    dailyLimit?: number;
    businessHoursStart?: number;
    businessHoursEnd?: number;
  };
  workspaceName?: string;
  schedulingLink?: string;
  competitors?: string[];
};

export async function POST(req: Request) {
  try {
    const ws = await ensureDefaultWorkspace();
    const body = await readJson<Body>(req);
    const current = getWorkspaceSettings(ws);

    const updated = await db.workspace.update({
      where: { id: ws.id },
      data: {
        ...(body.workspaceName ? { name: body.workspaceName } : {}),
        settings: JSON.stringify({
          ...current,
          ...(body.alertChannels ? { alertChannels: body.alertChannels } : {}),
          ...(body.schedulingLink !== undefined
            ? { schedulingLink: body.schedulingLink.trim().slice(0, 300) || undefined }
            : {}),
          ...(body.safety ? { safety: { ...current.safety, ...body.safety } } : {}),
          ...(body.competitors !== undefined
            ? {
                competitors: body.competitors
                  .map((c) => String(c).trim().slice(0, 80))
                  .filter(Boolean)
                  .slice(0, 10),
              }
            : {}),
        }),
      },
    });
    return ok({
      workspace: {
        id: updated.id,
        name: updated.name,
        settings: getWorkspaceSettings(updated),
      },
    });
  } catch (err) {
    return apiError(err);
  }
}
