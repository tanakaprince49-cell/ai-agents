import { NextRequest, NextResponse } from "next/server";

/**
 * Lightweight single-tenant auth gate for gdeck.
 *
 * Set APP_PASSWORD in the environment to enable: every page and API call then
 * requires a session cookie (obtained at /login). Leave APP_PASSWORD unset to
 * disable the gate entirely (e.g. local development).
 *
 * Exceptions that bypass the gate:
 *  - /login and /api/auth/* (the login flow itself)
 *  - /api/health (deployment diagnostics, no sensitive data)
 *  - requests carrying "Authorization: Bearer <CRON_SECRET>" (Vercel Cron)
 */

const COOKIE_NAME = "gdeck_session";

async function sessionToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`gdeck-session:v1:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function middleware(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();

  const { pathname } = req.nextUrl;

  // Always accessible
  if (
    pathname === "/login" ||
    pathname.startsWith("/api/auth") ||
    pathname === "/api/health" ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  // Cron entrypoints (Vercel Cron sends this header automatically)
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") ?? "";
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return NextResponse.next();
  }

  const cookie = req.cookies.get(COOKIE_NAME)?.value;
  const expected = await sessionToken(password);
  if (cookie && cookie === expected) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized — sign in at /login" },
      { status: 401 },
    );
  }

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
