import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { transportForMailbox, withMailboxConfig } from "@/lib/mail";
import { generateMessageId } from "@/lib/mail/mime";
import { alertEmailHtml, alertEmailSubject, alertEmailText } from "@/lib/mail/templates";
import { getWorkspaceSettings, parseJsonField, type AlertChannels } from "@/lib/workspace";

export type ChannelResult = { channel: string; ok: boolean; detail: string };

export type AlertPayload = {
  workspace: string;
  lead: {
    name: string;
    company: string;
    email: string | null;
    fitScore: number;
    buyingSignal: string | null;
  };
  intent: string;
  summary: string;
  suggestedReply: string | null;
  meetingLink?: string | null;
  urgencyMinutes: number;
  thread: { direction: string; body: string; at: string }[];
  dashboardUrl: string;
};

type AlertWithLead = Prisma.LeadReplyAlertGetPayload<{ include: { lead: true } }>;

async function payloadFromAlert(workspaceId: string, alertId: string): Promise<{ workspaceName: string; payload: AlertPayload }> {
  const alert: AlertWithLead = await db.leadReplyAlert.findUniqueOrThrow({
    where: { id: alertId },
    include: { lead: true },
  });
  const workspace = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const lead = alert.lead;
  return {
    workspaceName: workspace.name,
    payload: {
      workspace: workspace.name,
      lead: {
        name: lead?.contactName ?? "Unknown",
        company: lead?.companyName ?? "Unknown",
        email: lead?.email ?? null,
        fitScore: lead?.fitScore ?? 0,
        buyingSignal: lead?.buyingSignal ?? null,
      },
      intent: alert.intentCategory,
      summary: alert.summary,
      suggestedReply: alert.suggestedReply,
      meetingLink: alert.meetingLink ?? null,
      urgencyMinutes: alert.urgencyMinutes,
      thread: parseJsonField<AlertPayload["thread"]>(alert.transcript, []),
      dashboardUrl: `${env.appUrl}/alerts`,
    },
  };
}

// ── Channel formatters ────────────────────────────────────────────────────────

function headline(p: AlertPayload): string {
  if (p.intent === "POSITIVE_INTEREST") return `:fire: *HOT LEAD — ${p.lead.company}*`;
  if (p.intent === "OBJECTION_OR_QUESTION") return `:question: *QUESTION — ${p.lead.company}*`;
  if (p.intent === "TIMING_LATER") return `:hourglass: *LATER — ${p.lead.company}*`;
  return `:email: *NEW REPLY — ${p.lead.company}*`;
}

function plainHeadline(p: AlertPayload): string {
  if (p.intent === "POSITIVE_INTEREST") return `🔥 HOT LEAD: ${p.lead.company} replied with interest`;
  if (p.intent === "OBJECTION_OR_QUESTION") return `❓ QUESTION: ${p.lead.company} replied`;
  if (p.intent === "TIMING_LATER") return `⏳ LATER: ${p.lead.company} replied — not right now`;
  return `✉️ NEW REPLY: ${p.lead.company}`;
}

function slackFormat(p: AlertPayload) {
  return {
    text: `🔥 HOT LEAD: ${p.lead.company} replied with interest`,
    blocks: [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `${headline(p)} (fit ${p.lead.fitScore}/100)\n_${p.summary}_\n*Signal:* ${p.lead.buyingSignal ?? "n/a"}\n*Email:* ${p.lead.email ?? "n/a"}${p.intent === "POSITIVE_INTEREST" ? `\n⏱ Respond within *${p.urgencyMinutes} minutes* for best conversion.` : ""}`,
        },
      },
      { type: "section", text: { type: "mrkdwn", text: `*Suggested reply:*\n${p.suggestedReply ?? "—"}` } },
      {
        type: "actions",
        elements: [{ type: "button", text: { type: "plain_text", text: "Open gdeck" }, url: p.dashboardUrl }],
      },
    ],
  };
}

function discordFormat(p: AlertPayload) {
  return {
    content: plainHeadline(p),
    embeds: [
      {
        title: `${p.lead.company} (fit ${p.lead.fitScore}/100)`,
        description: p.summary,
        fields: [
          { name: "Buying signal", value: (p.lead.buyingSignal ?? "n/a").slice(0, 200) },
          { name: "Email", value: p.lead.email ?? "n/a" },
          { name: "Suggested reply", value: (p.suggestedReply ?? "—").slice(0, 1000) },
          ...(p.intent === "POSITIVE_INTEREST"
            ? [{ name: "Speed-to-lead", value: `Respond within ${p.urgencyMinutes} minutes`, inline: true }]
            : []),
        ],
        url: p.dashboardUrl,
      },
    ],
  };
}

// ── Channel senders ───────────────────────────────────────────────────────────

async function sendTelegram(cfg: { botToken: string; chatId: string }, p: AlertPayload): Promise<ChannelResult> {
  const text = [
    `${plainHeadline(p)} (${p.lead.fitScore}/100)`,
    p.summary,
    p.lead.buyingSignal ? `Signal: ${p.lead.buyingSignal}` : "",
    p.lead.email ? `Email: ${p.lead.email}` : "",
    p.intent === "POSITIVE_INTEREST" ? `⏱ Respond within ${p.urgencyMinutes} min: ${p.dashboardUrl}` : p.dashboardUrl,
  ]
    .filter(Boolean)
    .join("\n");
  const res = await fetch(`https://api.telegram.org/bot${cfg.botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: cfg.chatId, text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return { channel: "telegram", ok: false, detail: `HTTP ${res.status}` };
  return { channel: "telegram", ok: true, detail: "Message delivered" };
}

async function sendWebhook(url: string, channel: string, body: unknown): Promise<ChannelResult> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return { channel, ok: false, detail: `HTTP ${res.status}` };
  return { channel, ok: true, detail: "Webhook delivered" };
}

async function sendEmailAlert(to: string, p: AlertPayload, workspaceId: string): Promise<ChannelResult> {
  const subject = alertEmailSubject(p);
  const text = alertEmailText(p);
  const html = alertEmailHtml(p);

  const smtpHost = env.alerts.smtpHost || env.smtp.host;
  if (!smtpHost) {
    // No SMTP server configured — deliver through the workspace's connected
    // mailbox (e.g. the Gmail they connected via OAuth) so alert emails work
    // for real with zero extra setup.
    const mailbox = await db.mailbox.findFirst({
      where: { workspaceId, status: "ACTIVE" },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    });
    if (!mailbox) {
      return { channel: "email", ok: false, detail: "No SMTP configured and no connected mailbox to send through" };
    }
    try {
      const transport = transportForMailbox(mailbox);
      await transport.send(
        withMailboxConfig(
          {
            from: mailbox.email,
            to,
            subject,
            text,
            html,
            messageId: generateMessageId("alert", mailbox.email.split("@")[1] ?? undefined),
            config: undefined,
          },
          mailbox,
        ),
      );
      return { channel: "email", ok: true, detail: `Sent to ${to} via ${mailbox.email}` };
    } catch (err) {
      return { channel: "email", ok: false, detail: err instanceof Error ? err.message : String(err) };
    }
  }
  try {
    const nodemailer = await import("nodemailer");
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: env.alerts.smtpPort || env.smtp.port || 587,
      secure: (env.alerts.smtpPort || env.smtp.port) === 465,
      auth:
        env.alerts.smtpUser || env.smtp.user
          ? { user: env.alerts.smtpUser || env.smtp.user, pass: env.alerts.smtpPass || env.smtp.pass }
          : undefined,
    });
    try {
      await transporter.sendMail({ from: env.alerts.smtpFrom, to, subject, text, html });
    } finally {
      transporter.close();
    }
    return { channel: "email", ok: true, detail: `Sent to ${to}` };
  } catch (err) {
    return { channel: "email", ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}

// ── Channel resolution ────────────────────────────────────────────────────────

function resolveChannels(workspace: { settings: unknown }): AlertChannels {
  const settings = getWorkspaceSettings(workspace);
  const channels = settings.alertChannels ?? {};
  return {
    email: channels.email?.to ? channels.email : env.alerts.emailTo ? { to: env.alerts.emailTo } : undefined,
    telegram: channels.telegram?.botToken
      ? channels.telegram
      : env.alerts.telegramBotToken && env.alerts.telegramChatId
        ? { botToken: env.alerts.telegramBotToken, chatId: env.alerts.telegramChatId }
        : undefined,
    slack: channels.slack?.webhookUrl ? channels.slack : env.alerts.slackWebhookUrl ? { webhookUrl: env.alerts.slackWebhookUrl } : undefined,
    discord: channels.discord?.webhookUrl ? channels.discord : env.alerts.discordWebhookUrl ? { webhookUrl: env.alerts.discordWebhookUrl } : undefined,
    webhook: channels.webhook?.url ? channels.webhook : env.alerts.genericWebhookUrl ? { url: env.alerts.genericWebhookUrl } : undefined,
  };
}

async function fanOut(channels: AlertChannels, payload: AlertPayload, workspaceId: string): Promise<ChannelResult[]> {
  const results: ChannelResult[] = [{ channel: "in_app", ok: true, detail: "Visible in the Hot Leads dashboard" }];

  const jobs: Promise<ChannelResult>[] = [];
  if (channels.email?.to) jobs.push(sendEmailAlert(channels.email.to, payload, workspaceId));
  if (channels.telegram?.botToken) jobs.push(sendTelegram(channels.telegram, payload));
  if (channels.slack?.webhookUrl) jobs.push(sendWebhook(channels.slack.webhookUrl, "slack", slackFormat(payload)));
  if (channels.discord?.webhookUrl) jobs.push(sendWebhook(channels.discord.webhookUrl, "discord", discordFormat(payload)));
  if (channels.webhook?.url) jobs.push(sendWebhook(channels.webhook.url, "webhook", payload));

  const settled = await Promise.allSettled(jobs);
  for (const s of settled) {
    if (s.status === "fulfilled") results.push(s.value);
    else results.push({ channel: "unknown", ok: false, detail: String(s.reason).slice(0, 200) });
  }
  return results;
}

/** Push one hot-lead alert to every configured channel (in-app always works). */
export async function dispatchLeadAlert(input: {
  workspaceId: string;
  alertId: string;
}): Promise<ChannelResult[]> {
  const alert = await db.leadReplyAlert.findUniqueOrThrow({ where: { id: input.alertId } });
  const workspace = await db.workspace.findUniqueOrThrow({ where: { id: input.workspaceId } });
  const { payload } = await payloadFromAlert(input.workspaceId, input.alertId);
  const channels = resolveChannels(workspace);
  const results = await fanOut(channels, payload, input.workspaceId);

  await db.leadReplyAlert.update({
    where: { id: alert.id },
    data: { channelResults: JSON.stringify(results) },
  }).catch(() => undefined);
  return results;
}

/** Settings → "Send test alert" button. */
export async function dispatchTestAlert(workspaceId: string): Promise<ChannelResult[]> {
  const workspace = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const channels = resolveChannels(workspace);

  const testPayload: AlertPayload = {
    workspace: workspace.name,
    lead: {
      name: "Test Lead",
      company: "Sample Business Co",
      email: "test@example.com",
      fitScore: 87,
      buyingSignal: "Hiring an office manager (sample signal)",
    },
    intent: "POSITIVE_INTEREST",
    summary: "This is a TEST alert from gdeck. If you can read this, the channel works!",
    suggestedReply: "Test suggested reply — in a real alert this is AI-drafted for you to copy/send.",
    meetingLink: "https://calendly.com/your-name/15min",
    urgencyMinutes: 15,
    thread: [
      { direction: "OUTBOUND", body: "(sample outreach email)", at: new Date().toISOString() },
      { direction: "INBOUND", body: "Hi — this looks interesting, can you send pricing? (sample reply)", at: new Date().toISOString() },
    ],
    dashboardUrl: `${env.appUrl}/alerts`,
  };

  const configured = [channels.email, channels.telegram, channels.slack, channels.discord, channels.webhook].filter(Boolean).length;
  const results = await fanOut(channels, testPayload, workspaceId);
  if (configured === 0) {
    results.push({
      channel: "none",
      ok: false,
      detail: "No external alert channels configured — add one below or set env vars",
    });
  }
  return results;
}
