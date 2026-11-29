import { apiError, ok } from "@/lib/api";
import { getAiUsageToday, getQuotaBlock } from "@/lib/ai/rate-limiter";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Session-gated engine status — open while signed in to see if Max AI is
 *  ready or resting (daily quota), plus the last few engine errors for
 *  diagnostics. */
export async function GET() {
  try {
    const [usage, blockedUntil, recentErrors] = await Promise.all([
      getAiUsageToday(),
      getQuotaBlock(),
      db.aIUsageLog.findMany({
        where: { status: { in: ["ERROR", "RATE_LIMITED"] } },
        orderBy: { createdAt: "desc" },
        take: 3,
        select: { operation: true, status: true, error: true, model: true, createdAt: true },
      }),
    ]);
    const resting = blockedUntil !== null && blockedUntil.getTime() > Date.now();
    return ok({
      engine: "Max AI",
      status: resting ? "resting" : "ready",
      requestsToday: usage.requestsToday,
      dailyLimit: usage.rpdLimit,
      backAt: resting && blockedUntil ? blockedUntil.toISOString() : null,
      resetsAt: usage.quotaResetAt ?? null,
      checkedAt: new Date().toISOString(),
      lastErrors: recentErrors.map((e) => ({
        op: e.operation,
        status: e.status,
        model: e.model,
        at: e.createdAt.toISOString(),
        error: (e.error ?? "").slice(0, 300),
      })),
    });
  } catch (err) {
    return apiError(err);
  }
}
