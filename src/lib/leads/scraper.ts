import * as cheerio from "cheerio";
import { domainFromUrl, truncate } from "@/lib/utils";

export type SiteProfile = {
  ok: boolean;
  url: string;
  businessName: string;
  title: string;
  description: string;
  headings: string[];
  textExcerpt: string;
  emails: string[];
  socialLinks: string[];
  triggerEvidence: string[];
  error?: string;
};

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const ROLE_PREFIXES = ["info@", "support@", "sales@", "contact@", "hello@", "admin@", "office@"];

const TRIGGER_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "Hiring", re: /\b(now )?hiring\b|\bwe're hiring\b|\bjoin (our|the) team\b|\bcareers?\b/i },
  { label: "New location / expansion", re: /\bnew (location|branch|office|clinic)\b|\bgrand opening\b|\bnow open\b|\bsecond location\b/i },
  { label: "Under construction / placeholder", re: /\bunder construction\b|\bcoming soon\b|\bplaceholder\b|\bwebsite (is )?being rebuilt\b/i },
  { label: "Franchise / reseller opportunity", re: /\bfranchise\b|\bpartner (with us|program)\b|\breseller\b/i },
  { label: "Outdated tech", re: /\b(c)201[0-9]\b|\bsquarespace\b|\bwix\.com\b|\bjquery-1\.\b/i },
];

const USER_AGENT =
  "Mozilla/5.0 (compatible; gdeck/0.1; +https://gdeck.org/bot)";

async function fetchText(url: string, timeoutMs = 6_000): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Cheerio-based public website scrape. Never touches private data. */
export async function scrapeSite(rawUrl: string): Promise<SiteProfile> {
  const url = rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`;
  const profile: SiteProfile = {
    ok: false,
    url,
    businessName: "",
    title: "",
    description: "",
    headings: [],
    textExcerpt: "",
    emails: [],
    socialLinks: [],
    triggerEvidence: [],
  };

  let html = "";
  try {
    html = await fetchText(url);
  } catch (err) {
    // try plain http fallback (some small-business sites have no TLS)
    try {
      if (url.startsWith("https://")) html = await fetchText(url.replace("https://", "http://"), 4_000);
    } catch {
      profile.error = err instanceof Error ? err.message : String(err);
      return profile;
    }
  }
  if (!html) {
    profile.error = "Empty response";
    return profile;
  }

  try {
    const $ = cheerio.load(html);
    $("script, style, noscript, svg, iframe").remove();

    profile.title = truncate($("title").first().text().trim(), 120);
    profile.businessName =
      $('meta[property="og:site_name"]').attr("content")?.trim() ||
      profile.title.split(/[|\-–—]/)[0].trim() ||
      domainFromUrl(url);
    profile.description =
      $('meta[name="description"]').attr("content")?.trim() ||
      $('meta[property="og:description"]').attr("content")?.trim() ||
      "";

    $("h1, h2, h3").each((_i, el) => {
      const t = $(el).text().trim();
      if (t && profile.headings.length < 12) profile.headings.push(truncate(t, 100));
    });

    const bodyText = $("body").text().replace(/\s+/g, " ").trim();
    profile.textExcerpt = truncate(bodyText, 4000);

    // emails from mailto links + regex over the raw HTML (covers plain text)
    const found = new Set<string>();
    for (const m of html.matchAll(/mailto:([^"'?]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)) {
      found.add(m[1].trim().toLowerCase());
    }
    for (const m of bodyText.match(EMAIL_RE) ?? []) found.add(m.toLowerCase());

    // No email on the homepage? Follow up to 2 contact-ish pages — that is
    // where small businesses actually publish their address.
    if (found.size === 0) {
      const origin = new URL(url).origin;
      const contactUrls = new Set<string>();
      $("a[href]").each((_i, el) => {
        if (contactUrls.size >= 2) return;
        const href = ($(el).attr("href") ?? "").trim();
        if (!/contact|about|impressum/i.test(href)) return;
        try {
          const u = new URL(href, url);
          if (u.origin === origin) contactUrls.add(u.toString().split("#")[0]);
        } catch {
          // ignore malformed hrefs
        }
      });
      if (contactUrls.size === 0) {
        contactUrls.add(`${origin}/contact`);
        contactUrls.add(`${origin}/contact-us`);
      }
      for (const contactUrl of Array.from(contactUrls).slice(0, 2)) {
        try {
          const contactHtml = await fetchText(contactUrl, 4_000);
          for (const m of contactHtml.matchAll(/mailto:([^"'?]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)) {
            found.add(m[1].trim().toLowerCase());
          }
          const contactText = cheerio.load(contactHtml)("body").text();
          for (const m of contactText.match(EMAIL_RE) ?? []) found.add(m.toLowerCase());
        } catch {
          // page missing or unreachable — try the next candidate
        }
        if (found.size > 0) break;
      }
    }

    profile.emails = Array.from(found).slice(0, 5);

    // social links
    const socials = new Set<string>();
    $('a[href]').each((_i, el) => {
      const href = $(el).attr("href") ?? "";
      if (/https?:\/\/(www\.)?(linkedin\.com|twitter\.com|x\.com|facebook\.com|instagram\.com)/i.test(href)) {
        socials.add(href.split("?")[0]);
      }
    });
    profile.socialLinks = Array.from(socials).slice(0, 6);

    // concrete buying-trigger evidence
    const haystack = `${profile.title}\n${profile.description}\n${profile.headings.join("\n")}\n${bodyText}`;
    for (const trigger of TRIGGER_PATTERNS) {
      if (trigger.re.test(haystack)) profile.triggerEvidence.push(trigger.label);
    }
    const copyrightYear = haystack.match(/(?:©|&copy;|copyright)\s*(\d{4})/i);
    if (copyrightYear && Number(copyrightYear[1]) < new Date().getFullYear() - 1) {
      profile.triggerEvidence.push(`Copyright stuck at ${copyrightYear[1]} (site likely unmaintained)`);
    }

    profile.ok = true;
    return profile;
  } catch (err) {
    profile.error = err instanceof Error ? err.message : String(err);
    return profile;
  }
}

export function pickBestEmail(emails: string[]): string | null {
  if (emails.length === 0) return null;
  const nonRole = emails.find((e) => !ROLE_PREFIXES.some((p) => e.startsWith(p)));
  return nonRole ?? emails[0];
}
