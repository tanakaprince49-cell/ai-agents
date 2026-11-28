import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { SESSION_COOKIE, createSessionValue, sessionCookieOptions } from "@/lib/session";

export const dynamic = "force-dynamic";

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

type Body = { password?: string };

/** Password login (Option 1). Google sign-in lives at /api/auth/google/start. */
export async function POST(req: Request) {
  const body = await readJson<Body>(req);
  const password = process.env.APP_PASSWORD;
  if (!password) {
    return NextResponse.json({ ok: false, error: "Password gate disabled (APP_PASSWORD not set)" }, { status: 400 });
  }
  if (!body.password || !constantTimeEqual(body.password, password)) {
    await new Promise((r) => setTimeout(r, 400)); // slow brute-force slightly
    return NextResponse.json({ ok: false, error: "Incorrect password" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSessionValue("password:owner"), sessionCookieOptions());
  return res;
}
