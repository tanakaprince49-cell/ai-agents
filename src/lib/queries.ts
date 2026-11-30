import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getAiUsageToday } from "@/lib/ai/rate-limiter";
import {
  getWorkspaceSettings,
  parseJsonField,
  type AgentName,
  type AgentRunEntry,
  type WorkspaceSettings,
} from "@/lib/workspace";
import { summarizeAgentRuns } from "@/lib/agents/run-log";
import { LeadStatus, MessageDirection, MessageStatus } from "@/lib/enums";
import { startOfLocalDay } from "@/lib/utils";

export type DashboardStats = {
  leads: { total: number; byStatus: Record<string, number> };
  emailsSentToday: number;
  dailyCap: number;
  bounceRate: number;
  hotAlertsOpen: number;
  mailboxes: {
    id: string;
    label: string;
    email: string;
    provider: string;
    status: string;
    sentToday: number;
    dailyLimit: number;
    bounceCount: number;
    sentTotal: number;
  }[];
  campaign: {
    id: string;
    businessName: string;
    status: string;
    approvalMode: string;
    lastDiscoveryAt: string | null;
  } | null;
  workspace: { name: string; planTier: string; monthlyLeadQuota: number; leadsUsedThisMonth: number };
  agents: {
    competitors: string[];
    latest: Record<AgentName, AgentRunEntry | null>;
    recent: AgentRunEntry[];
  };
};

export async function getDashboardStats(workspaceId: string): Promise<DashboardStats> {
  const dayStart = startOfLocalDay();
  const [groupByStatus, sentToday, hotAlerts, mailboxes, campaign, workspace] =
    await Promise.all([
      db.lead.groupBy({ by: ["status"], where: { workspaceId }, _count: { _all: true } }),
      db.outreachMessage.count({
        where: {
          workspaceId,
          direction: MessageDirection.OUTBOUND,
          status: MessageStatus.SENT,
          sentAt: { gte: dayStart },
        },
      }),
      db.leadReplyAlert.count({ where: { workspaceId, acknowledgedAt: null } }),
      db.mailbox.findMany({ where: { workspaceId }, orderBy: { createdAt: "asc" } }),
      db.campaign.findFirst({ where: { workspaceId }, orderBy: { createdAt: "desc" } }),
      db.workspace.findUniqueOrThrow({ where: { id: workspaceId } }),
    ]);

  const byStatus: Record<string, number> = {};
  let total = 0;
  for (const row of groupByStatus) {
    byStatus[row.status] = row._count._all;
    total += row._count._all;
  }

  const sentTotal = mailboxes.reduce((acc, m) => acc + m.sentTotal, 0);
  const bounceTotal = mailboxes.reduce((acc, m) => acc + m.bounceCount, 0);
  const dailyCap = mailboxes
    .filter((m) => m.status === "ACTIVE")
    .reduce((acc, m) => acc + Math.min(m.dailyLimit, env.maxMailboxDailyLimit), 0);

  return {
    leads: { total, byStatus },
    emailsSentToday: sentToday,
    dailyCap,
    bounceRate: sentTotal > 0 ? (bounceTotal / sentTotal) * 100 : 0,
    hotAlertsOpen: hotAlerts,
    mailboxes: mailboxes.map((m) => ({
      id: m.id,
      label: m.label,
      email: m.email,
      provider: m.provider,
      status: m.status,
      sentToday: m.sentToday,
      dailyLimit: Math.min(m.dailyLimit, env.maxMailboxDailyLimit),
      bounceCount: m.bounceCount,
      sentTotal: m.sentTotal,
    })),
    campaign: campaign
      ? {
          id: campaign.id,
          businessName: campaign.businessName,
          status: campaign.status,
          approvalMode: campaign.approvalMode,
          lastDiscoveryAt: campaign.lastDiscoveryAt?.toISOString() ?? null,
        }
      : null,
    workspace: {
      name: workspace.name,
      planTier: workspace.planTier,
      monthlyLeadQuota: Math.max(workspace.monthlyLeadQuota, env.freeMonthlyQuota),
      leadsUsedThisMonth: workspace.leadsUsedThisMonth,
    },
    agents: (() => {
      const settings = getWorkspaceSettings(workspace);
      const { latest, recent } = summarizeAgentRuns(settings);
      return { competitors: settings.competitors ?? [], latest, recent };
    })(),
  };
}

export type LeadRow = {
  id: string;
  companyName: string;
  domain: string | null;
  email: string | null;
  contactName: string | null;
  buyingSignal: string | null;
  fitScore: number;
  status: string;
  verificationStatus: string;
  verificationReason: string | null;
  sourceUrl: string | null;
  rawContext: unknown;
  createdAt: string;
  latestMessage: {
    id: string;
    subject: string | null;
    body: string;
    status: string;
    aiDraft: boolean;
    error: string | null;
    sentAt: string | null;
  } | null;
};

export async function getLeadsPageData(workspaceId: string, statusFilter?: string, campaignId?: string) {
  const campaigns = await db.campaign.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, businessName: true, status: true, approvalMode: true, lastDiscoveryAt: true },
  });
  const campaign = campaignId
    ? (campaigns.find((c) => c.id === campaignId) ?? campaigns[0] ?? null)
    : (campaigns[0] ?? null);

  const where: Prisma.LeadWhereInput = {
    workspaceId,
    // Only narrow to one campaign when the user explicitly picked one —
    // the default view shows every campaign's pipeline together.
    ...(campaignId && campaign ? { campaignId: campaign.id } : {}),
    ...(statusFilter && statusFilter !== "all"
      ? { status: statusFilter }
      : { status: { notIn: [LeadStatus.SUPPRESSED, LeadStatus.DISCARDED] } }),
  };

  const leads = await db.lead.findMany({
    where,
    orderBy: [{ fitScore: "desc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      messages: {
        where: { direction: MessageDirection.OUTBOUND },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  const rows: LeadRow[] = leads.map((l) => {
    const msg = l.messages[0];
    return {
      id: l.id,
      companyName: l.companyName,
      domain: l.domain,
      email: l.email,
      contactName: l.contactName,
      buyingSignal: l.buyingSignal,
      fitScore: l.fitScore,
      status: l.status,
      verificationStatus: l.verificationStatus,
      verificationReason: l.verificationReason,
      sourceUrl: l.sourceUrl,
      rawContext: l.rawContext,
      createdAt: l.createdAt.toISOString(),
      latestMessage: msg
        ? {
            id: msg.id,
            subject: msg.subject,
            body: msg.body,
            status: msg.status,
            aiDraft: msg.aiDraft,
            error: msg.error,
            sentAt: msg.sentAt?.toISOString() ?? null,
          }
        : null,
    };
  });

  return {
    campaign: campaign
      ? {
          id: campaign.id,
          businessName: campaign.businessName,
          status: campaign.status,
          approvalMode: campaign.approvalMode,
          lastDiscoveryAt: campaign.lastDiscoveryAt?.toISOString() ?? null,
        }
      : null,
    campaigns: campaigns.map((c) => ({ id: c.id, businessName: c.businessName })),
    leads: rows,
  };
}

export async function getAlertsPageData(workspaceId: string) {
  const alerts = await db.leadReplyAlert.findMany({
    where: { workspaceId },
    orderBy: [{ acknowledgedAt: "asc" }, { alertedAt: "desc" }],
    take: 50,
    include: { lead: true },
  });

  return alerts.map((a) => ({
    id: a.id,
    intentCategory: a.intentCategory,
    summary: a.summary,
    suggestedReply: a.suggestedReply,
    transcript: parseJsonField<{ direction: string; subject?: string | null; body: string; at: string }[]>(a.transcript, []),
    urgencyMinutes: a.urgencyMinutes,
    channelResults: parseJsonField<{ channel: string; ok: boolean; detail: string }[]>(a.channelResults, []),
    alertedAt: a.alertedAt.toISOString(),
    acknowledgedAt: a.acknowledgedAt?.toISOString() ?? null,
    lead: {
      id: a.lead?.id ?? "",
      companyName: a.lead?.companyName ?? "Unknown",
      contactName: a.lead?.contactName ?? null,
      email: a.lead?.email ?? null,
      fitScore: a.lead?.fitScore ?? 0,
      buyingSignal: a.lead?.buyingSignal ?? null,
      domain: a.lead?.domain ?? null,
    },
  }));
}

export async function getSettingsPageData(workspaceId: string) {
  const [workspace, mailboxes, usage] = await Promise.all([
    db.workspace.findUniqueOrThrow({ where: { id: workspaceId }, include: { owner: true } }),
    db.mailbox.findMany({ where: { workspaceId }, orderBy: { createdAt: "asc" } }),
    getAiUsageToday(),
  ]);

  const settings: WorkspaceSettings = getWorkspaceSettings(workspace);
  const campaign = await db.campaign.findFirst({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
    select: { id: true, businessName: true, approvalMode: true },
  });

  return {
    campaign,
    workspace: {
      id: workspace.id,
      name: workspace.name,
      planTier: workspace.planTier,
      monthlyLeadQuota: workspace.monthlyLeadQuota,
      leadsUsedThisMonth: workspace.leadsUsedThisMonth,
      stripeCustomerId: workspace.stripeCustomerId,
    },
    settings: {
      alertChannels: settings.alertChannels ?? {},
      safety: settings.safety ?? {},
      schedulingLink: settings.schedulingLink ?? "",
      competitors: settings.competitors ?? [],
    },
    profile: settings.profile ?? {},
    owner: { email: workspace.owner.email, name: workspace.owner.name },
    mailboxes: mailboxes.map((m) => ({
      id: m.id,
      provider: m.provider,
      label: m.label,
      email: m.email,
      dailyLimit: Math.min(m.dailyLimit, env.maxMailboxDailyLimit),
      sentToday: m.sentToday,
      sentTotal: m.sentTotal,
      bounceCount: m.bounceCount,
      status: m.status,
      isPrimary: m.isPrimary,
    })),
    usage,
    envFlags: {
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
    },
  };
}
