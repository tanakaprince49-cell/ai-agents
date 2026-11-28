/**
 * gdeck session helpers — shared by the password login route, the Google
 * OAuth callback, and the edge middleware. Uses only Web Crypto so it runs
 * in both the Node.js and Edge runtimes.
 *
 * Cookie value format: v1.<identity-base64url>.<hmac-sha256(identity)>
 * The HMAC key is derived from APP_ENCRYPTION_KEY (falling back to
 * APP_PASSWORD in dev), so cookies cannot be forged without the secret.
 */

export const SESSION_COOKIE = "gdeck_session";
export const OAUTH_STATE_COOKIE = "gdeck_oauth_state";
export const GMAIL_STATE_COOKIE = "gdeck_gmail_state";

function secret(): string {
  return (
    process.env.APP_ENCRYPTION_KEY ||
    process.env.APP_PASSWORD ||
    "gdeck-dev-insecure-secret"
  );
}

function bytesToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacHex(message: string, key: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
  return bytesToHex(signature);
}

function toBase64Url(input: string): string {
  return btoa(input).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(input: string): string {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  return atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionValue(identity: string): Promise<string> {
  const payload = toBase64Url(identity);
  const sig = await hmacHex(payload, secret());
  return `v1.${payload}.${sig}`;
}

export async function verifySessionValue(value: string | undefined): Promise<string | null> {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;
  const [, payload, sig] = parts;
  const expected = await hmacHex(payload, secret());
  if (!constantTimeEqual(sig, expected)) return null;
  try {
    return fromBase64Url(payload);
  } catch {
    return null;
  }
}

export function sessionCookieOptions(maxAgeSeconds = 60 * 60 * 24 * 30) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: maxAgeSeconds,
    path: "/",
  };
}

export function randomState(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes.buffer);
}

/** Is any auth gate active at all? */
export function authGateEnabled(): boolean {
  return Boolean(
    (process.env.APP_PASSWORD && process.env.APP_PASSWORD.length > 0) ||
      (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  );
}

export function googleAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** Google OAuth: open sign-up — anyone with a Google account can join.
 *  To run a private instance, set AUTH_ALLOWED_EMAILS to a comma-separated
 *  allowlist and only those emails get in. Empty/unset = open to everyone. */
export function isEmailAllowed(email: string): boolean {
  const raw = (process.env.AUTH_ALLOWED_EMAILS ?? "").trim();
  if (!raw) return true; // open sign-up
  const allowed = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.toLowerCase());
}
