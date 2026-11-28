import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { startOfLocalDay, sleep } from "@/lib/utils";

export class RateLimitExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RateLimitExceededError";
  }
}

function minuteWindowStart(now = new Date()): Date {
  return new Date(now.getTime() - 60_000);
}

/**
 * DB-backed rate limiter shared by the Next.js server and the background
 * worker process, so RPM/RPD accounting stays correct across processes.
 * A usage log row is written for every AI attempt (see usage.ts).
 *
 * Interactive routes live inside a 60s serverless budget, so this waits at
 * most ONE short window before throwing a clean, readable error — sleeping
 * longer is what used to push requests over the edge into a 504.
 */
export async function acquireAiSlot(maxWaitMs = 5_000): Promise<void> {
  for (let i = 0; i < 2; i++) {
    const now = new Date();
    const sinceMinute = minuteWindowStart(now);
    const sinceDay = startOfLocalDay(now);

    const [rpmUsed, rpdUsed] = await Promise.all([
      db.aIUsageLog.count({ where: { createdAt: { gte: sinceMinute } } }),
      db.aIUsageLog.count({ where: { createdAt: { gte: sinceDay } } }),
    ]);

    if (rpdUsed >= env.geminiRpdLimit) {
      throw new RateLimitExceededError(
        `Gemini daily free-tier quota reached (${rpdUsed}/${env.geminiRpdLimit} requests today). Resets at local midnight.`,
      );
    }
    if (rpmUsed < env.geminiRpmLimit) return;

    if (i === 0) {
      // One short wait for the oldest request in the window to age out, then
      // a single recheck — no longer, or the request dies at the edge.
      const oldest = await db.aIUsageLog.findFirst({
        where: { createdAt: { gte: sinceMinute } },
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
  const sinceDay = startOfLocalDay();
  const [count, agg] = await Promise.all([
    db.aIUsageLog.count({ where: { createdAt: { gte: sinceDay } } }),
    db.aIUsageLog.aggregate({
      where: { createdAt: { gte: sinceDay }, status: "OK" },
      _sum: { tokensEstimate: true },
    }),
  ]);
  const lastMinute = await db.aIUsageLog.count({
    where: { createdAt: { gte: new Date(Date.now() - 60_000) } },
  });
  return {
    requestsToday: count,
    tokensToday: agg._sum.tokensEstimate ?? 0,
    requestsLastMinute: lastMinute,
    rpmLimit: env.geminiRpmLimit,
    rpdLimit: env.geminiRpdLimit,
  };
}
