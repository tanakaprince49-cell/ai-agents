import { createHash } from "crypto";
import { extractIcp } from "@/lib/ai";
import { apiError, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { scrapeSite } from "@/lib/leads/scraper";
import { ensureDefaultWorkspace, getWorkspaceSettings } from "@/lib/workspace";
import { domainFromUrl } from "@/lib/utils";
import type { IcpExtraction } from "@/lib/ai/types";

/** Long-running pipeline route — allow up to 60s on Vercel. */
export const maxDuration = 60;

type Body = {
  websiteUrl?: string;
  offerDescription?: string;
  location?: string;
  niche?: string;
};

// ── Strict input guards ─────────────────────────────────────────────────────
// Every byte sent to Gemini costs free-tier quota, so inputs are validated
// and capped BEFORE any scrape or AI call. Over-limit fields are truncated,
// absurd payloads rejected outright.
const LIMITS = { url: 200, offer: 1500, location: 100, niche: 100 } as const;
const MAX_BODY_CHARS = 6_000;

function cleanStr(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function cleanUrl(v: unknown): string | null {
  const raw = cleanStr(v, LIMITS.url);
  if (!raw) return null;
  try {
    const u = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** How long a cached analysis stays fresh for identical inputs. */
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/** Final onboarding step: scrape the owner's site and run AI ICP extraction. */
export async function POST(req: Request) {
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_CHARS) {
      throw new Error(
        `Payload too large (${raw.length} chars, limit ${MAX_BODY_CHARS}). Keep the offer description under ${LIMITS.offer} characters.`,
      );
    }
    let body: Body;
    try {
      body = JSON.parse(raw) as Body;
    } catch {
      body = {};
    }

    const websiteUrl = cleanUrl(body.websiteUrl);
    if (body.websiteUrl && !websiteUrl) {
      throw new Error("That website URL doesn't look valid — use something like https://yourbusiness.com");
    }
    const offerDescription = cleanStr(body.offerDescription, LIMITS.offer);
    const location = cleanStr(body.location, LIMITS.location);
    const niche = cleanStr(body.niche, LIMITS.niche);

    // Run the two biggest cold-start costs concurrently instead of stacking
    // them: the website scrape and the database workspace bootstrap.
    const scrapePromise = websiteUrl ? scrapeSite(websiteUrl) : Promise.resolve(null);
    const [ws, profile] = await Promise.all([ensureDefaultWorkspace(), scrapePromise]);

    let businessName = "";
    let websiteText = offerDescription;
    let scrapeOk = false;
    let scrapeError: string | undefined;

    if (profile) {
      scrapeOk = profile.ok;
      scrapeError = profile.error;
      businessName = profile.businessName || domainFromUrl(websiteUrl!);
      if (profile.ok) {
        websiteText = [
          `Title: ${profile.title}`,
          profile.description ? `Description: ${profile.description}` : "",
          `Headings: ${profile.headings.join(" | ")}`,
          `Content: ${profile.textExcerpt}`,
        ]
          .filter(Boolean)
          .join("\n");
      }
    }

    if (!websiteText) {
      websiteText = "No website content available. Founder description: " + (offerDescription || "(none provided)");
    }
    if (!businessName) businessName = domainFromUrl(websiteUrl ?? "My Business") || "My Business";

    // ── Result cache: identical inputs within 24h are served free ──────────
    // Double-clicks, wizard auto-retries after a timeout, and page reloads
    // must never burn another Gemini call for the same answers.
    const hash = createHash("sha256")
      .update(JSON.stringify([businessName, websiteText, location, niche]))
      .digest("hex")
      .slice(0, 24);

    const settings = getWorkspaceSettings(ws);
    const cached = settings.analysisCache;
    if (
      cached &&
      cached.hash === hash &&
      Date.now() - new Date(cached.createdAt).getTime() < CACHE_TTL_MS
    ) {
      return ok({
        businessName: cached.businessName,
        scrape: { ok: scrapeOk, error: scrapeError ?? null },
        extraction: cached.extraction as IcpExtraction,
        cached: true,
      });
    }

    const extraction = await extractIcp({
      businessName,
      websiteText,
      location: location || undefined,
      niche: niche || undefined,
      workspaceId: ws.id,
    });

    // Persist the cache (best-effort — a cache write failure must not fail
    // the analysis the user just paid tokens for).
    try {
      await db.workspace.update({
        where: { id: ws.id },
        data: {
          settings: JSON.stringify({
            ...settings,
            analysisCache: { hash, businessName, extraction, createdAt: new Date().toISOString() },
          }),
        },
      });
    } catch {
      /* cache write is best-effort */
    }

    return ok({
      businessName,
      scrape: { ok: scrapeOk, error: scrapeError ?? null },
      extraction,
      cached: false,
    });
  } catch (err) {
    return apiError(err);
  }
}
