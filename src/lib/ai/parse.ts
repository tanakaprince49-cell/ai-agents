/** Tolerant JSON extraction from LLM output: strips code fences, finds the
 *  outermost object/array, and repairs trailing commas before parsing. */
export function parseJsonLoose<T>(raw: string): T {
  let text = (raw ?? "").trim();

  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const firstObj = text.indexOf("{");
  const firstArr = text.indexOf("[");
  let start = -1;
  if (firstObj >= 0 && (firstArr < 0 || firstObj < firstArr)) start = firstObj;
  else if (firstArr >= 0) start = firstArr;
  if (start > 0) text = text.slice(start);

  try {
    return JSON.parse(text) as T;
  } catch {
    /* fall through to repair */
  }

  const repaired = text.replace(/,\s*([}\]])/g, "$1");
  try {
    return JSON.parse(repaired) as T;
  } catch {
    throw new Error(`AI provider returned non-JSON output: ${text.slice(0, 200)}`);
  }
}

export function isRateLimitError(err: unknown): boolean {
  const e = err as { status?: number | string; message?: string; code?: string };
  const status = Number(e?.status ?? NaN);
  if (status === 429 || status === 503) return true;
  const text = `${e?.message ?? ""} ${e?.code ?? ""}`.toLowerCase();
  return (
    text.includes("429") ||
    text.includes("resource_exhausted") ||
    text.includes("quota") ||
    text.includes("rate limit") ||
    text.includes("too many requests") ||
    text.includes("overloaded")
  );
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

/** True when Google rejected the call because the DAILY free-tier quota is
 *  exhausted (as opposed to the per-minute bucket). Daily exhaustion lasts
 *  for hours — retrying is pure waste, so callers must fail fast instead. */
export function isDailyQuotaError(err: unknown): boolean {
  const text = `${(err as { message?: string })?.message ?? ""}`.toLowerCase();
  return (
    text.includes("per_day") ||
    text.includes("perday") ||
    text.includes("per day") ||
    text.includes("daily") ||
    text.includes("free_tier_requests")
  );
}

/** Best-effort extraction of Google's "retry in …" hint, in ms (capped 24h). */
export function parseRetryAfterMs(err: unknown): number | null {
  const text = `${(err as { message?: string })?.message ?? ""}`;
  // Structured RetryInfo: "retryDelay":"47434s"
  const retryDelay = text.match(/"retryDelay"\s*:\s*"([\d.]+)s"/i);
  if (retryDelay) return Math.min(Math.ceil(Number(retryDelay[1]) * 1000), 24 * 3_600_000);
  // Prose form: "Please retry in 13h10m34.169058264s"
  const prose = text.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i);
  if (prose && (prose[1] || prose[2] || prose[3])) {
    const ms =
      (Number(prose[1] || 0) * 3600 + Number(prose[2] || 0) * 60 + Number(prose[3] || 0)) * 1000;
    return Math.min(Math.ceil(ms), 24 * 3_600_000);
  }
  return null;
}
