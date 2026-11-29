import { apiError, ok } from "@/lib/api";
import { getAiUsageToday, getQuotaBlock } from "@/lib/ai/rate-limiter";

export const dynamic = "force-dynamic";

/** Session-gated engine status — open while signed in to see if Max AI is
 *  ready or resting (daily quota). */
export async function GET() {
  try {
    const [usage, blockedUntil] = await Promise.all([getAiUsageToday(), getQuotaBlock()]);
    const resting = blockedUntil !== null && blockedUntil.getTime() > Date.now();
    return ok({
      engine: "Max AI",
      status: resting ? "resting" : "ready",
      requestsToday: usage.requestsToday,
      dailyLimit: usage.rpdLimit,
      backAt: resting && blockedUntil ? blockedUntil.toISOString() : null,
      resetsAt: usage.quotaResetAt ?? null,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    return apiError(err);
  }
}
