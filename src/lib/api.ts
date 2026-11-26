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
