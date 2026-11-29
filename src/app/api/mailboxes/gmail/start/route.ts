import { NextResponse } from "next/server";
import { GMAIL_STATE_COOKIE, randomState, googleAuthConfigured } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Starts the Google OAuth flow for CONNECTING A GMAIL SENDING MAILBOX.
 * Same OAuth client as sign-in — just add this redirect URI in Google Cloud:
 *   https://your-domain/api/mailboxes/gmail/callback
 * Scopes: gmail.send (outreach) + gmail.readonly (reply polling).
 * prompt=consent + access_type=offline guarantees a refresh_token.
 */
export async function GET(req: Request) {
  const origin = process.env.APP_URL || new URL(req.url).origin;

  if (!googleAuthConfigured()) {
    return NextResponse.redirect(
      `${origin}/settings?gmail_error=${encodeURIComponent("Google OAuth is not configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET missing)")}`,
    );
  }

  const state = randomState();
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${origin}/api/mailboxes/gmail/callback`,
    response_type: "code",
    scope:
      "openid email https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/meetings.space.created",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });

  const res = NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
  );
  res.cookies.set(GMAIL_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  });
  return res;
}
