import { NextResponse } from "next/server";
import { OAUTH_STATE_COOKIE, randomState, googleAuthConfigured } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Starts the Google OAuth 2.0 authorization-code flow ("Sign in with Google").
 * Requires GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET — an OAuth 2.0 Web client
 * from Google Cloud Console, NOT a service account.
 */
export async function GET(req: Request) {
  const origin = process.env.APP_URL || new URL(req.url).origin;

  // Private-beta access gate: the product is locked behind an access code
  // (landing page stays public). Override the default via ACCESS_CODE env.
  const expectedCode = process.env.ACCESS_CODE || "tanaka";
  const providedCode = new URL(req.url).searchParams.get("code") ?? "";
  if (providedCode !== expectedCode) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("Invalid access code — gdeck is in private beta. Ask us for a code to get in.")}`,
    );
  }

  if (!googleAuthConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent("Google sign-in is not configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET missing)")}`);
  }

  const state = randomState();
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    include_granted_scopes: "true",
    prompt: "select_account",
    state,
  });

  const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600, // 10 minutes to complete consent
    path: "/",
  });
  return res;
}
