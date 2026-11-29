import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  authGateEnabled,
  verifySessionValue,
} from "@/lib/session";

/**
 * gdeck auth gate.
 *
 * Enabled when APP_PASSWORD (password login) or GOOGLE_CLIENT_ID +
 * GOOGLE_CLIENT_SECRET (Google sign-in) are configured. Every page and API
 * then requires a valid session cookie — issued at /login or via the Google
 * OAuth flow.
 *
 * Always accessible:
 *  - /login, /api/auth/* (login flows), /api/health (diagnostics)
 *  - requests with "Authorization: Bearer <CRON_SECRET>" (Vercel Cron)
 */

export async function middleware(req: NextRequest) {
  if (!authGateEnabled()) return NextResponse.next();

  const { pathname } = req.nextUrl;

  if (
    pathname === "/" || // public landing page (also checked by Google verification)
    pathname === "/privacy.html" || // public legal pages — required for OAuth verification
    pathname === "/terms.html" ||
    pathname === "/robots.txt" || // SEO infrastructure — must be crawlable
    pathname === "/sitemap.xml" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/login" ||
    pathname.startsWith("/api/auth") ||
    pathname === "/api/health" ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/images/") ||
    pathname.startsWith("/icon") ||
    pathname.startsWith("/apple-icon") ||
    pathname === "/favicon.ico" ||
    /\.(?:png|jpg|jpeg|webp|svg|ico)$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") ?? "";
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return NextResponse.next();
  }

  const identity = await verifySessionValue(req.cookies.get(SESSION_COOKIE)?.value);
  if (identity) return NextResponse.next();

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
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/).*)"],
};
