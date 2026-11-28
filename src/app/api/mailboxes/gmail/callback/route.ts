import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { GMAIL_STATE_COOKIE } from "@/lib/session";

export const dynamic = "force-dynamic";

function settingsRedirect(origin: string, params: Record<string, string>): NextResponse {
  const qs = new URLSearchParams(params).toString();
  return NextResponse.redirect(`${origin}/settings?${qs}`);
}

function decodeEmail(idToken: string): string | null {
  try {
    const payload = idToken.split(".")[1];
    if (!payload) return null;
    const b64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const data = JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as {
      email?: string;
      email_verified?: boolean;
    };
    return data.email && data.email_verified !== false ? data.email : null;
  } catch {
    return null;
  }
}

/**
 * Gmail connect callback: verifies state, exchanges the code for a refresh
 * token, and saves an encrypted GMAIL_API mailbox. One click and the user
 * sends + receives replies through their own Gmail — no app passwords.
 */
export async function GET(req: NextRequest) {
  const origin = process.env.APP_URL || new URL(req.url).origin;
  const url = new URL(req.url);

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return settingsRedirect(origin, { gmail_error: `Gmail connect cancelled: ${oauthError}` });
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expectedState = req.cookies.get(GMAIL_STATE_COOKIE)?.value;
  if (!code || !state || !expectedState || state !== expectedState) {
    return settingsRedirect(origin, {
      gmail_error: "Gmail connect could not be verified (state mismatch). Try again.",
    });
  }

  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return settingsRedirect(origin, { gmail_error: "Google OAuth is not configured" });
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${origin}/api/mailboxes/gmail/callback`,
      grant_type: "authorization_code",
    }).toString(),
    signal: AbortSignal.timeout(20_000),
  });
  if (!tokenRes.ok) {
    const text = await tokenRes.text().catch(() => "");
    return settingsRedirect(origin, {
      gmail_error: `Google token exchange failed: ${text.slice(0, 140)}`,
    });
  }
  const tokens = (await tokenRes.json()) as {
    refresh_token?: string;
    id_token?: string;
    scope?: string;
  };

  if (!tokens.refresh_token) {
    return settingsRedirect(origin, {
      gmail_error:
        "Google did not return a refresh token. Remove gdeck in your Google account permissions and connect again.",
    });
  }
  const email = tokens.id_token ? decodeEmail(tokens.id_token) : null;
  if (!email) {
    return settingsRedirect(origin, { gmail_error: "Could not read the Gmail address" });
  }

  const ws = await ensureDefaultWorkspace();
  const config = JSON.stringify({
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: encryptSecret(process.env.GOOGLE_CLIENT_SECRET),
    refreshToken: encryptSecret(tokens.refresh_token),
    userEmail: email,
  });

  const existing = await db.mailbox.findFirst({ where: { workspaceId: ws.id, email } });
  if (existing) {
    await db.mailbox.update({
      where: { id: existing.id },
      data: { provider: "GMAIL_API", config, status: "ACTIVE" },
    });
  } else {
    const count = await db.mailbox.count({ where: { workspaceId: ws.id } });
    await db.mailbox.create({
      data: {
        workspaceId: ws.id,
        provider: "GMAIL_API",
        label: `Gmail — ${email}`,
        email,
        config,
        status: "ACTIVE",
        isPrimary: count === 0,
      },
    });
  }

  const res = settingsRedirect(origin, { gmail: "connected" });
  res.cookies.set(GMAIL_STATE_COOKIE, "", { httpOnly: true, maxAge: 0, path: "/" });
  return res;
}
