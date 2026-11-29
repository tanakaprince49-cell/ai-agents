import { OAuth2Client } from "google-auth-library";

/**
 * Create a real Google Meet space via the Meet API, using the connected
 * mailbox's OAuth credentials (requires the meetings.space.created scope,
 * granted when the mailbox is connected). Returns the join link, or null when
 * the scope hasn't been granted yet (older connections) or Google errors —
 * callers must treat null as "no link" and continue without one.
 */
export async function createMeetSpace(cfg: {
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
}): Promise<string | null> {
  if (!cfg.clientId || !cfg.clientSecret || !cfg.refreshToken) return null;
  try {
    const client = new OAuth2Client(cfg.clientId, cfg.clientSecret);
    client.setCredentials({ refresh_token: cfg.refreshToken });
    const { token } = await client.getAccessToken();
    if (!token) return null;

    const res = await fetch("https://meet.googleapis.com/v2/spaces", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.warn(`[meet] space creation failed (${res.status}) — scope may not be granted yet`);
      return null;
    }
    const space = (await res.json()) as { meetingUri?: string };
    return space.meetingUri ?? null;
  } catch (err) {
    console.warn("[meet] space creation error:", err instanceof Error ? err.message : err);
    return null;
  }
}
