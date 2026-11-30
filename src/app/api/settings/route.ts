export const dynamic = "force-dynamic";

import { apiError, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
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

    // Daily send limit: user-selectable 1..MAX_MAILBOX_DAILY_LIMIT. The
    // workspace setting is the single source of truth — every mailbox is
    // synced to the same value so a stale per-mailbox cap can't silently
    // override the user's choice.
    let safety = body.safety ? { ...current.safety, ...body.safety } : current.safety;
    let syncedDailyLimit: number | null = null;
    if (body.safety?.dailyLimit !== undefined) {
      const n = Math.round(Number(body.safety.dailyLimit));
      if (!Number.isFinite(n) || n < 1 || n > env.maxMailboxDailyLimit) {
        throw new Error(
          `Daily send limit must be a whole number between 1 and ${env.maxMailboxDailyLimit}.`,
        );
      }
      syncedDailyLimit = n;
      safety = { ...safety, dailyLimit: n };
    }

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
          ...(body.safety ? { safety } : {}),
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

    if (syncedDailyLimit !== null) {
      await db.mailbox.updateMany({
        where: { workspaceId: ws.id },
        data: { dailyLimit: syncedDailyLimit },
      });
    }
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
