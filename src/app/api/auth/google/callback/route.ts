import { NextRequest, NextResponse } from "next/server";
import {
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE,
  createSessionValue,
  isEmailAllowed,
  sessionCookieOptions,
} from "@/lib/session";
import { db } from "@/lib/db";
import { ensureDefaultWorkspace, getWorkspaceSettings } from "@/lib/workspace";

export const dynamic = "force-dynamic";

type IdTokenPayload = { email?: string; email_verified?: boolean; name?: string; picture?: string };

function decodeIdToken(idToken: string): IdTokenPayload {
  const payload = idToken.split(".")[1];
  if (!payload) throw new Error("Malformed id_token");
  const b64 = payload.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as IdTokenPayload;
}

function loginRedirect(origin: string, error: string): NextResponse {
  return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error)}`);
}

/** OAuth 2.0 callback: verify state, exchange the code, validate the email
 *  against AUTH_ALLOWED_EMAILS, and issue the gdeck session cookie. */
export async function GET(req: NextRequest) {
  const origin = process.env.APP_URL || new URL(req.url).origin;
  const url = new URL(req.url);

  const oauthError = url.searchParams.get("error");
  if (oauthError) return loginRedirect(origin, `Google sign-in cancelled: ${oauthError}`);

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expectedState = req.cookies.get(OAUTH_STATE_COOKIE)?.value;
  if (!code || !state || !expectedState || state !== expectedState) {
    return loginRedirect(origin, "Sign-in could not be verified (state mismatch). Try again.");
  }

  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return loginRedirect(origin, "Google sign-in is not configured");
  }

  // Exchange the authorization code for tokens
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }).toString(),
    signal: AbortSignal.timeout(20_000),
  });
  if (!tokenRes.ok) {
    const text = await tokenRes.text().catch(() => "");
    return loginRedirect(origin, `Google token exchange failed: ${text.slice(0, 140)}`);
  }
  const tokens = (await tokenRes.json()) as { id_token?: string };
  if (!tokens.id_token) return loginRedirect(origin, "Google did not return an id_token");

  let email: string | undefined;
  let verified = false;
  let googleName: string | undefined;
  let googlePicture: string | undefined;
  try {
    const payload = decodeIdToken(tokens.id_token);
    email = payload.email;
    verified = payload.email_verified === true;
    googleName = payload.name;
    googlePicture = payload.picture;
  } catch {
    return loginRedirect(origin, "Could not read the Google identity");
  }
  if (!email || !verified) {
    return loginRedirect(origin, "Google account has no verified email address");
  }

  // Open sign-up by default; if AUTH_ALLOWED_EMAILS is set, enforce it.
  if (!isEmailAllowed(email)) {
    return loginRedirect(origin, `${email} is not on the gdeck allowlist (AUTH_ALLOWED_EMAILS)`);
  }

  // Persist the Google identity into the workspace profile (first sign-in),
  // and route brand-new users through the /welcome onboarding.
  const ws = await ensureDefaultWorkspace();
  const settings = getWorkspaceSettings(ws);
  const profile = {
    ...(settings.profile ?? {}),
    email: settings.profile?.email ?? email,
    name: settings.profile?.name ?? googleName,
    image: settings.profile?.image ?? googlePicture,
  };
  await db.workspace.update({
    where: { id: ws.id },
    data: { settings: JSON.stringify({ ...settings, profile }) },
  });
  await db.user.upsert({
    where: { email },
    update: googleName ? { name: googleName } : {},
    create: { email, name: googleName ?? null },
  });

  const destination = profile.onboardedAt ? "/dashboard" : "/welcome";
  const res = NextResponse.redirect(`${origin}${destination}`);
  res.cookies.set(SESSION_COOKIE, await createSessionValue(`google:${email.toLowerCase()}`), sessionCookieOptions());
  res.cookies.set(OAUTH_STATE_COOKIE, "", { httpOnly: true, maxAge: 0, path: "/" });
  return res;
}
