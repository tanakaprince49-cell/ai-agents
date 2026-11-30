import { MessageStatus, PlanTier } from "@/lib/enums";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { SESSION_COOKIE, verifySessionValue } from "@/lib/session";

export type AlertChannels = {
  email?: { to: string };
  telegram?: { botToken: string; chatId: string };
  slack?: { webhookUrl: string };
  discord?: { webhookUrl: string };
  webhook?: { url: string };
};

export type UserProfile = {
  name?: string;
  email?: string;
  /** Google picture URL or an uploaded photo (data URL, resized client-side). */
  image?: string;
  role?: string;
  industry?: string;
  sellingTo?: string;
  useCase?: string;
  teamSize?: string;
  /** ISO timestamp — set when the first-time /welcome onboarding completes. */
  onboardedAt?: string;
};

export type AgentName = "ORCHESTRATOR" | "COMPETITOR_RESEARCH" | "EMAIL_OUTREACH";

export type AgentRunEntry = {
  id: string;
  agent: AgentName;
  /** e.g. morning_plan, evening_summary, daily_scan, pipeline */
  kind: string;
  status: "OK" | "SKIPPED" | "ERROR";
  summary: string;
  data?: unknown;
  createdAt: string;
};

export type WorkspaceSettings = {
  alertChannels?: AlertChannels;
  safety?: {
    dailyLimit?: number;
    businessHoursStart?: number;
    businessHoursEnd?: number;
  };
  profile?: UserProfile;
  /** Owner's scheduling link (Calendly etc.) — included by the AI when a
   *  prospect shows buying intent. No extra Google scopes needed. */
  schedulingLink?: string;
  /** Competitor names the Competitor Research agent scans every morning. */
  competitors?: string[];
  /** Round-robin cursor — with multiple campaigns in Full Auto, the morning
   *  run scans ONE campaign per day and rotates, so Serper credit usage stays
   *  flat (3 credits/morning) no matter how many campaigns exist. */
  campaignScanCursor?: number;
  /** Round-robin cursor — the agent scans max 3 competitors per morning and
   *  rotates through the list on later days to keep search credits flat. */
  competitorScanCursor?: number;
  /** Rolling agent run log (newest last, capped) — powers the dashboard
   *  "Your AI Team" card. Stored here so no schema migration is needed. */
  agentRuns?: AgentRunEntry[];
  /** Last successful onboarding analysis, keyed by a hash of its inputs.
   *  Retries/double-clicks with identical inputs are served from here
   *  instead of burning another Gemini call. */
  analysisCache?: {
    hash: string;
    businessName: string;
    extraction: unknown;
    createdAt: string;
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

function slugify(email: string): string {
  return (
    email
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "user"
  );
}

/** Every signed-in Google account gets its OWN workspace — created on first
 *  sign-in. This is what isolates each user's campaigns, leads, and mailboxes. */
export async function ensureWorkspaceForEmail(email: string, name?: string | null) {
  const normalized = email.trim().toLowerCase();
  const user = await db.user.upsert({
    where: { email: normalized },
    update: name ? { name } : {},
    create: { email: normalized, name: name ?? null },
  });

  const existing = await db.workspace.findFirst({
    where: { ownerUserId: user.id },
    orderBy: { createdAt: "asc" },
  });
  if (existing) return existing;

  const slug = `${slugify(normalized)}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    return await db.workspace.create({
      data: {
        name: name ? `${name}'s Workspace` : "My Business",
        slug,
        ownerUserId: user.id,
        planTier: PlanTier.FREE_TRIAL,
        monthlyLeadQuota: env.freeMonthlyQuota,
        settings: JSON.stringify({}),
      },
    });
  } catch {
    // Concurrent first sign-in: another request created it first.
    const created = await db.workspace.findFirst({
      where: { ownerUserId: user.id },
      orderBy: { createdAt: "asc" },
    });
    if (created) return created;
    throw new Error("Could not create or find the user workspace");
  }
}

/** Email of the currently signed-in Google user, or null when there is no
 *  request scope (background worker, scripts, one-off crons). */
async function currentSessionEmail(): Promise<string | null> {
  try {
    const { cookies } = await import("next/headers");
    const value = cookies().get(SESSION_COOKIE)?.value;
    const identity = await verifySessionValue(value);
    if (identity?.startsWith("google:")) return identity.slice("google:".length);
  } catch {
    // Outside a request scope (worker/seed) or no valid session.
  }
  return null;
}

/** Returns the workspace for the signed-in user, creating it on first login.
 *  Falls back to the first workspace only when there is no session at all
 *  (background worker, CLI scripts). */
export async function ensureDefaultWorkspace() {
  const email = await currentSessionEmail();
  if (email) return ensureWorkspaceForEmail(email);

  const existing = await db.workspace.findFirst({
    orderBy: { createdAt: "asc" },
  });
  if (existing) return existing;

  // Never auto-create a shared/default workspace — that single-tenant shell
  // is exactly how seeded demo data used to leak into every account.
  // Workspaces are created per user at Google sign-in (ensureWorkspaceForEmail).
  throw new Error("No workspace exists yet — sign in with Google to create your workspace.");
}

/** All workspaces — used by the worker and Vercel Cron, which run outside
 *  any user session and must process every tenant. */
export async function listWorkspaceIds(): Promise<string[]> {
  const rows = await db.workspace.findMany({ select: { id: true } });
  return rows.map((r) => r.id);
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
  // No paywall while gdeck is free: every workspace gets at least the free
  // monthly quota, even rows created when the default was lower.
  return Math.max(0, Math.max(ws.monthlyLeadQuota, env.freeMonthlyQuota) - ws.leadsUsedThisMonth);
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
