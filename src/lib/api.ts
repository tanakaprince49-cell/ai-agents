import { NextResponse } from "next/server";
import { RateLimitExceededError } from "@/lib/ai/rate-limiter";

export function apiError(err: unknown, fallbackStatus = 400) {
  const message = err instanceof Error ? err.message : String(err);
  const status =
    err instanceof RateLimitExceededError
      ? 429
      : /not found|no campaign|no sent outreach/i.test(message)
        ? 404
        : fallbackStatus;
  console.error(`[api] ${message}`);
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

export function ok(data: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: true, ...data });
}

/**
 * Guard for cron entrypoints (GET variants of process/poll/discovery).
 * When CRON_SECRET is set, requests must carry
 * "Authorization: Bearer <CRON_SECRET>" (Vercel Cron adds this automatically)
 * or "?secret=<CRON_SECRET>". When unset (local dev), access is allowed.
 */
export function assertCronAccess(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true;
  const provided =
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    new URL(req.url).searchParams.get("secret") ||
    "";
  return provided.length > 0 && provided === secret;
}

export function unauthorized() {
  return NextResponse.json({ ok: false, error: "Unauthorized cron request" }, { status: 401 });
}
