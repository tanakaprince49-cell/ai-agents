import { extractIcp } from "@/lib/ai";
import { apiError, ok, readJson } from "@/lib/api";
import { scrapeSite } from "@/lib/leads/scraper";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { domainFromUrl } from "@/lib/utils";

/** Long-running pipeline route — allow up to 60s on Vercel. */
export const maxDuration = 60;

type Body = {
  websiteUrl?: string;
  offerDescription?: string;
  location?: string;
  niche?: string;
};

/** Final onboarding step: scrape the owner's site and run AI ICP extraction. */
export async function POST(req: Request) {
  try {
    const body = await readJson<Body>(req);

    // Run the two biggest cold-start costs concurrently instead of stacking
    // them: the website scrape and the database workspace bootstrap.
    const scrapePromise = body.websiteUrl
      ? scrapeSite(body.websiteUrl)
      : Promise.resolve(null);
    const [, profile] = await Promise.all([ensureDefaultWorkspace(), scrapePromise]);

    let businessName = "";
    let websiteText = (body.offerDescription ?? "").trim();
    let scrapeOk = false;
    let scrapeError: string | undefined;

    if (profile) {
      scrapeOk = profile.ok;
      scrapeError = profile.error;
      businessName = profile.businessName || domainFromUrl(body.websiteUrl!);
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
      websiteText = "No website content available. Founder description: " + (body.offerDescription || "(none provided)");
    }
    if (!businessName) businessName = domainFromUrl(body.websiteUrl ?? "My Business") || "My Business";

    const extraction = await extractIcp({
      businessName,
      websiteText,
      location: body.location,
      niche: body.niche,
    });

    return ok({
      businessName,
      scrape: { ok: scrapeOk, error: scrapeError ?? null },
      extraction,
    });
  } catch (err) {
    return apiError(err);
  }
}
