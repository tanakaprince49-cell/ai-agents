import crypto from "node:crypto";
import { env } from "@/lib/env";

/**
 * AES-256-GCM encryption for mailbox credentials stored in the database.
 * Format: v1:<iv-base64>:<authTag-base64>:<ciphertext-base64>
 * Key is derived from APP_ENCRYPTION_KEY via SHA-256.
 */
function deriveKey(): Buffer {
  return crypto.createHash("sha256").update(env.encryptionKey).digest();
}

export function encryptSecret(plain: string): string {
  if (!plain) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", deriveKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
}

export function decryptSecret(payload: string): string {
  if (!payload) return "";
  if (!payload.startsWith("v1:")) return payload; // tolerate plaintext
  try {
    const [, ivB64, tagB64, dataB64] = payload.split(":");
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      deriveKey(),
      Buffer.from(ivB64, "base64"),
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]);
    return dec.toString("utf8");
  } catch {
    return "";
  }
}

export function maskSecret(value: string): string {
  if (!value) return "";
  if (value.length <= 4) return "••••";
  return `${value.slice(0, 2)}${"•".repeat(Math.min(10, value.length - 4))}${value.slice(-2)}`;
}
