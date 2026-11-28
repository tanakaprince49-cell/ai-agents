import { MessageStatus, PlanTier } from "@/lib/enums";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export type AlertChannels = {
  email?: { to: string };
  telegram?: { botToken: string; chatId: string };
  slack?: { webhookUrl: string };
  discord?: { webhookUrl: string };
  webhook?: { url: string };
};

export type WorkspaceSettings = {
  alertChannels?: AlertChannels;
  safety?: {
    dailyLimit?: number;
    businessHoursStart?: number;
    businessHoursEnd?: number;
  };
};

/** Parse a JSON-serialized database string field (tolerant). */
export { parseJsonField } from "@/lib/utils";
import { parseJsonField } from "@/lib/utils";

export function getWorkspaceSettings(workspace: {
  settings: unknown;
}): WorkspaceSettings {
  return parseJsonField<WorkspaceSettings>(workspace.settings, {});
}

/** Single-tenant-by-default bootstrap: returns the first workspace, creating a
 *  default owner + workspace on first run. Multi-tenant: swap this for a
 *  session-aware lookup once auth is added. */
export async function ensureDefaultWorkspace() {
  const existing = await db.workspace.findFirst({
    orderBy: { createdAt: "asc" },
  });
  if (existing) return existing;

  const user = await db.user.upsert({
    where: { email: "founder@gdeck.org" },
    update: {},
    create: { email: "founder@gdeck.org", name: "Founder" },
  });

  try {
    return await db.workspace.create({
      data: {
        name: "My Business",
        slug: "main",
        ownerUserId: user.id,
        planTier: PlanTier.FREE_TRIAL,
        monthlyLeadQuota: 50,
        settings: JSON.stringify({}),
      },
    });
  } catch {
    // Serverless race: another concurrent request created it first.
    const created = await db.workspace.findFirst({ orderBy: { createdAt: "asc" } });
    if (created) return created;
    throw new Error("Could not create or find the default workspace");
  }
}

/** Sandbox mailbox is a DEMO/dev utility — never auto-created in production.
 *  (You can still add one manually via Settings → Mailboxes for UI testing.) */
export async function ensureSandboxMailbox(workspaceId: string) {
  if (!env.demoMode) {
    const existing = await db.mailbox.findFirst({
      where: { workspaceId, provider: "SANDBOX" },
    });
    return existing; // null in production unless added manually
  }
  const existing = await db.mailbox.findFirst({
    where: { workspaceId, provider: "SANDBOX" },
  });
  if (existing) return existing;
  try {
    return await db.mailbox.create({
      data: {
        workspaceId,
        provider: "SANDBOX",
        label: "Sandbox (no real emails)",
        email: "sandbox@gdeck.org",
        dailyLimit: env.mailboxDailyLimitDefault,
        isPrimary: true,
        status: "ACTIVE",
      },
    });
  } catch {
    const created = await db.mailbox.findFirst({
      where: { workspaceId, provider: "SANDBOX" },
    });
    if (created) return created;
    throw new Error("Could not create or find the sandbox mailbox");
  }
}

/** Monthly lead-quota bookkeeping (FREE_TRIAL 50 / STARTER_29 500). */
export async function checkAndRollQuotaPeriod(workspaceId: string) {
  const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const periodStart = new Date(ws.quotaPeriodStart);
  if (Date.now() - periodStart.getTime() > 30 * 24 * 3600 * 1000) {
    return db.workspace.update({
      where: { id: workspaceId },
      data: { leadsUsedThisMonth: 0, quotaPeriodStart: new Date() },
    });
  }
  return ws;
}

export function remainingLeadQuota(ws: { monthlyLeadQuota: number; leadsUsedThisMonth: number }): number {
  return Math.max(0, ws.monthlyLeadQuota - ws.leadsUsedThisMonth);
}

/** Cancel any pending outbound messages for a lead (opt-out / bounce). */
export async function cancelPendingMessagesForLead(leadId: string) {
  await db.outreachMessage.updateMany({
    where: {
      leadId,
      direction: "OUTBOUND",
      status: { in: [MessageStatus.QUEUED, MessageStatus.PENDING_APPROVAL, MessageStatus.DRAFT] },
    },
    data: { status: MessageStatus.CANCELLED },
  });
}
