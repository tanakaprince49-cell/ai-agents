import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { nextPacificMidnight, sleep, startOfPacificDay, utcTimeHM } from "@/lib/utils";

export class RateLimitExceededError extends Error {
  constructor(
    message: string,
    readonly resetAt?: Date,
  ) {
    super(message);
    this.name = "RateLimitExceededError";
  }
}

/** Thrown when the DAILY quota is known to be exhausted — callers must not
 *  retry until `resetAt`. Carries a user-readable message with the reset time. */
export class QuotaExhaustedError extends RateLimitExceededError {
  constructor(message: string, resetAt?: Date) {
    super(message, resetAt);
    this.name = "QuotaExhaustedError";
  }
}

// ── Quota circuit breaker ───────────────────────────────────────────────────
// When Google's DAILY quota is exhausted we persist a marker row. Every later
// AI attempt checks the marker FIRST and fails fast — zero API calls, zero
// burned quota, zero log spam — until the reset time passes. This is the
// single biggest token saver: a hammered 429 endpoint still consumes quota
// on Google's side, so "try anyway" is never allowed.

const CIRCUIT_OPERATION = "quota_circuit";

type CircuitMarker = { blockedUntil: string; reason?: string };

export async function tripQuotaCircuit(blockedUntil: Date, reason: string): Promise<void> {
  try {
    await db.aIUsageLog.create({
      data: {
        workspaceId: null, // quota is per API key = global across workspaces
        provider: "gemini",
        model: "-",
        operation: CIRCUIT_OPERATION,
        tokensEstimate: 0,
        status: "BLOCKED",
        error: JSON.stringify({
          blockedUntil: blockedUntil.toISOString(),
          reason,
        } satisfies CircuitMarker),
      },
    });
  } catch {
    /* bookkeeping must never break the pipeline */
  }
}

/** The time the AI engine reopens, or null when the circuit is closed. */
export async function getQuotaBlock(now = new Date()): Promise<Date | null> {
  try {
    const marker = await db.aIUsageLog.findFirst({
      where: { operation: CIRCUIT_OPERATION },
      orderBy: { createdAt: "desc" },
      select: { error: true },
    });
    if (!marker?.error) return null;
    const parsed = JSON.parse(marker.error) as Partial<CircuitMarker>;
    const until = parsed.blockedUntil ? new Date(parsed.blockedUntil) : null;
    if (!until || Number.isNaN(until.getTime())) return null;
    return until.getTime() > now.getTime() ? until : null;
  } catch {
    return null;
  }
}

function minuteWindowStart(now = new Date()): Date {
  return new Date(now.getTime() - 60_000);
}

// Only attempts that actually reached the engine count against the budget.
// RATE_LIMITED attempts were rejected before processing (Google does not
// bill 429s either) — counting them punished users for engine-side hiccups.
const REAL_CALLS = {
  operation: { not: CIRCUIT_OPERATION },
  status: { not: "RATE_LIMITED" },
} as const;

/**
 * DB-backed budget guard shared by the Next.js server and the background
 * worker, so accounting stays correct across processes and workspaces.
 *
 * Gate order (cheapest, most protective first):
 *   0. Circuit breaker — known daily exhaustion → fail fast, no API call.
 *   1. Global daily budget (Pacific day, Google's reset boundary).
 *   2. Per-workspace daily fair-share cap (successful calls only).
 *   3. Per-minute bucket — one short wait, then a clean readable error
 *      (interactive routes live inside a 60s serverless budget; sleeping
 *      longer is what used to push requests into 504s).
 */
export async function acquireAiSlot(maxWaitMs = 5_000, workspaceId?: string | null): Promise<void> {
  const blocked = await getQuotaBlock();
  if (blocked) {
    throw new QuotaExhaustedError(
      `Daily AI quota is used up on the free tier — the engine resumes at ${utcTimeHM(blocked)}. Nothing is being sent to Google in the meantime, so no tokens are wasted.`,
      blocked,
    );
  }

  for (let i = 0; i < 2; i++) {
    const now = new Date();
    const sinceMinute = minuteWindowStart(now);
    const sinceDay = startOfPacificDay(now);

    const [rpmUsed, rpdUsed, wsUsed] = await Promise.all([
      db.aIUsageLog.count({ where: { createdAt: { gte: sinceMinute }, ...REAL_CALLS } }),
      db.aIUsageLog.count({ where: { createdAt: { gte: sinceDay }, ...REAL_CALLS } }),
      workspaceId
        ? db.aIUsageLog.count({
            where: { createdAt: { gte: sinceDay }, workspaceId, status: "OK" },
          })
        : Promise.resolve(0),
    ]);

    if (rpdUsed >= env.geminiRpdLimit) {
      const resetAt = nextPacificMidnight(now);
      // Self-trip the circuit so later calls fail fast without a recount.
      await tripQuotaCircuit(resetAt, "local_daily_budget");
      throw new QuotaExhaustedError(
        `Daily AI budget reached (${rpdUsed}/${env.geminiRpdLimit} requests today). Resets at ${utcTimeHM(resetAt)} (midnight Pacific).`,
        resetAt,
      );
    }
    if (workspaceId && wsUsed >= env.geminiWorkspaceDailyCap) {
      throw new RateLimitExceededError(
        `This workspace used its daily share of the AI engine (${wsUsed}/${env.geminiWorkspaceDailyCap} completed calls). It resets at midnight Pacific — the cap keeps the shared free tier fair for every account.`,
        nextPacificMidnight(now),
      );
    }
    if (rpmUsed < env.geminiRpmLimit) return;

    if (i === 0) {
      // One short wait for the oldest request in the window to age out, then
      // a single recheck — no longer, or the request dies at the edge.
      const oldest = await db.aIUsageLog.findFirst({
        where: { createdAt: { gte: sinceMinute }, ...REAL_CALLS },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true },
      });
      const waitMs = oldest
        ? Math.max(oldest.createdAt.getTime() + 61_000 - now.getTime(), 1_500)
        : 4_000;
      await sleep(Math.min(waitMs, maxWaitMs));
      continue;
    }
  }
  throw new RateLimitExceededError(
    `AI engine is at its ${env.geminiRpmLimit}/min capacity right now — wait ~30 seconds and try again.`,
  );
}

export async function getAiUsageToday() {
  const sinceDay = startOfPacificDay();
  const [count, agg, lastMinute, blocked] = await Promise.all([
    db.aIUsageLog.count({ where: { createdAt: { gte: sinceDay }, ...REAL_CALLS } }),
    db.aIUsageLog.aggregate({
      where: { createdAt: { gte: sinceDay }, status: "OK" },
      _sum: { tokensEstimate: true },
    }),
    db.aIUsageLog.count({
      where: { createdAt: { gte: new Date(Date.now() - 60_000) }, ...REAL_CALLS },
    }),
    getQuotaBlock(),
  ]);
  return {
    requestsToday: count,
    tokensToday: agg._sum.tokensEstimate ?? 0,
    requestsLastMinute: lastMinute,
    rpmLimit: env.geminiRpmLimit,
    rpdLimit: env.geminiRpdLimit,
    workspaceDailyCap: env.geminiWorkspaceDailyCap,
    quotaResetAt: blocked ? blocked.toISOString() : null,
  };
}
