import { Mailbox } from "@prisma/client";
import { CampaignStatus, MailboxStatus } from "@/lib/enums";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getWorkspaceSettings } from "@/lib/workspace";
import { parseJsonField, randInt, sleep, startOfLocalDay } from "@/lib/utils";

export type SafetyConfig = {
  dailyLimit: number;
  startHour: number;
  endHour: number;
  timezone: string;
  jitterMinSec: number;
  jitterMaxSec: number;
  maxBouncePct: number;
  bounceMinSample: number;
};

export function getSafetyConfig(
  workspace: { settings: unknown } | null,
  mailbox?: Pick<Mailbox, "dailyLimit"> | null,
): SafetyConfig {
  const settings = workspace ? getWorkspaceSettings(workspace) : {};
  return {
    // Hard anti-spam ceiling: the effective cap is the LOWEST of the
    // per-mailbox value, the workspace setting, the env default, and the
    // absolute max (3/day — safe from volume-based spam triggers).
    dailyLimit: Math.min(
      mailbox?.dailyLimit ?? Number.MAX_SAFE_INTEGER,
      settings.safety?.dailyLimit ?? Number.MAX_SAFE_INTEGER,
      env.mailboxDailyLimitDefault,
      env.maxMailboxDailyLimit,
    ),
    startHour: settings.safety?.businessHoursStart ?? env.businessHoursStart,
    endHour: settings.safety?.businessHoursEnd ?? env.businessHoursEnd,
    timezone: env.businessTimezone,
    jitterMinSec: env.sendJitterSecondsMin,
    jitterMaxSec: env.sendJitterSecondsMax,
    maxBouncePct: env.maxBounceRatePercent,
    bounceMinSample: env.bounceMinSample,
  };
}

/** Current local hour, honoring BUSINESS_TIMEZONE when set. */
export function hourNow(timezone?: string): number {
  if (!timezone) return new Date().getHours();
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour12: false,
      hour: "numeric",
    }).formatToParts();
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    return Number.isFinite(hour) ? hour % 24 : new Date().getHours();
  } catch {
    return new Date().getHours();
  }
}

export type SendGateResult = { ok: boolean; reason?: string };

/** The pre-send safety gate: mailbox status, business hours, daily cap, bounce health. */
export async function checkCanSendNow(
  mailbox: Mailbox,
  workspace: { id: string; settings: unknown },
  opts: { ignoreSpacing?: boolean } = {},
): Promise<SendGateResult> {
  if (mailbox.status !== "ACTIVE") {
    return { ok: false, reason: "Mailbox is paused" };
  }

  // Random-spacing gate: after every send the mailbox gets a randomized
  // nextSendAt (60–150 min out), so emails trickle out at irregular,
  // human-looking times instead of machine bursts.
  const spacing = parseJsonField<{ nextSendAt?: string }>(mailbox.config, {});
  if (!opts.ignoreSpacing && spacing.nextSendAt) {
    const slot = new Date(spacing.nextSendAt);
    if (!Number.isNaN(slot.getTime()) && slot.getTime() > Date.now()) {
      return {
        ok: false,
        reason: `Anti-spam spacing — next send slot ${slot.toISOString().slice(11, 16)} UTC`,
      };
    }
  }

  const cfg = getSafetyConfig(workspace, mailbox);
  const hour = hourNow(cfg.timezone || undefined);
  if (hour < cfg.startHour || hour >= cfg.endHour) {
    return {
      ok: false,
      reason: `Outside business hours (${cfg.startHour}:00–${cfg.endHour}:00${cfg.timezone ? ` ${cfg.timezone}` : ""})`,
    };
  }

  // daily-cap roll-over
  const today = startOfLocalDay();
  const sentToday =
    mailbox.sentTodayDate && mailbox.sentTodayDate.getTime() === today.getTime()
      ? mailbox.sentToday
      : 0;
  if (sentToday >= cfg.dailyLimit) {
    return { ok: false, reason: `Daily cap reached (${sentToday}/${cfg.dailyLimit})` };
  }

  const bounce = await evaluateBounceHealth(mailbox);
  if (!bounce.ok) return { ok: false, reason: bounce.reason };

  return { ok: true };
}

export async function evaluateBounceHealth(
  mailbox: Mailbox,
): Promise<SendGateResult & { rate: number }> {
  const cfg = getSafetyConfig(null, mailbox);
  const total = mailbox.sentTotal;
  if (total < cfg.bounceMinSample) return { ok: true, rate: 0 };
  const rate = (mailbox.bounceCount / total) * 100;
  if (rate > cfg.maxBouncePct) {
    return {
      ok: false,
      rate,
      reason: `Bounce rate ${rate.toFixed(1)}% exceeds the ${cfg.maxBouncePct}% safety threshold — mailbox auto-paused`,
    };
  }
  return { ok: true, rate };
}

/** Count a successful send (with daily-counter roll-over) and schedule the
 *  NEXT send at a random offset (60–150 min) — this is what makes outbound
 *  mail arrive at different, human-looking times instead of bursts. */
export async function registerSend(mailboxId: string) {
  const today = startOfLocalDay();
  const mailbox = await db.mailbox.findUniqueOrThrow({ where: { id: mailboxId } });
  const sameDay = mailbox.sentTodayDate?.getTime() === today.getTime();
  const nextSendAt = new Date(Date.now() + randInt(60, 150) * 60_000).toISOString();
  const config = JSON.stringify({
    ...parseJsonField<Record<string, unknown>>(mailbox.config, {}),
    nextSendAt,
  });
  await db.mailbox.update({
    where: { id: mailboxId },
    data: {
      sentToday: sameDay ? mailbox.sentToday + 1 : 1,
      sentTodayDate: sameDay ? mailbox.sentTodayDate : today,
      sentTotal: mailbox.sentTotal + 1,
      config,
    },
  });
}

/** Count a hard bounce, suppress the lead, and auto-pause if the rate is unsafe. */
export async function registerBounce(input: {
  workspaceId: string;
  mailboxId: string;
  leadId?: string | null;
  email?: string | null;
  domain?: string | null;
  reason: string;
}) {
  const mailbox = await db.mailbox.findUniqueOrThrow({ where: { id: input.mailboxId } });
  await db.mailbox.update({
    where: { id: input.mailboxId },
    data: { bounceCount: mailbox.bounceCount + 1 },
  });

  if (input.leadId) {
    await db.lead.update({
      where: { id: input.leadId },
      data: { status: "SUPPRESSED", verificationStatus: "SUPPRESSED" },
    }).catch(() => undefined);
  }
  if (input.email) {
    await db.suppressionEntry.upsert({
      where: { email: input.email.toLowerCase() },
      update: { reason: input.reason },
      create: {
        workspaceId: input.workspaceId,
        email: input.email.toLowerCase(),
        domain: input.domain ?? input.email.split("@")[1] ?? null,
        reason: input.reason,
      },
    }).catch(() => undefined);
  }

  const health = await evaluateBounceHealth(await db.mailbox.findUniqueOrThrow({ where: { id: input.mailboxId } }));
  if (!health.ok) {
    await db.mailbox.update({
      where: { id: input.mailboxId },
      data: { status: MailboxStatus.PAUSED },
    });
    await db.campaign.updateMany({
      where: { workspaceId: input.workspaceId, status: CampaignStatus.ACTIVE },
      data: { status: CampaignStatus.PAUSED },
    });
    console.warn(`[safety] bounce threshold breached — mailbox ${mailbox.email} and campaigns auto-paused`);
  }
}

/** Randomized human-like delay between sends. */
export async function sleepJitter(cfg: SafetyConfig) {
  const [min, max] = [cfg.jitterMinSec, Math.max(cfg.jitterMinSec, cfg.jitterMaxSec)];
  await sleep(randInt(min, max) * 1000);
}

export function generateMessageId(namespace: string): string {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `<lp-${namespace}-${id}@gdeck.org>`;
}
