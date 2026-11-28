import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

const COOKIE_NAME = "gdeck_session";

function sessionToken(password: string): string {
  return crypto.createHash("sha256").update(`gdeck-session:v1:${password}`).digest("hex");
}

/** Constant-time-ish compare via hashed values. */
function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

type Body = { password?: string };

export async function POST(req: Request) {
  const body = await readJson<Body>(req);
  const password = process.env.APP_PASSWORD;
  if (!password) {
    return NextResponse.json({ ok: false, error: "Auth gate disabled (APP_PASSWORD not set)" }, { status: 400 });
  }
  if (!body.password || !safeEqual(body.password, password)) {
    // slow brute-force attempts down slightly
    await new Promise((r) => setTimeout(r, 400));
    return NextResponse.json({ ok: false, error: "Incorrect password" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, sessionToken(password), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30, // 30 days
    path: "/",
  });
  return res;
}
