export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function startOfLocalDay(now = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Google resets free-tier Gemini DAILY quotas at midnight Pacific Time —
 *  so daily accounting must use the Pacific day boundary, not server-local
 *  or UTC midnight, or the app thinks it has budget Google already spent. */
export function startOfPacificDay(now = new Date()): Date {
  const pt = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const utc = new Date(now.toLocaleString("en-US", { timeZone: "UTC" }));
  const offsetMs = pt.getTime() - utc.getTime(); // PT offset from UTC (negative)
  const ptMidnightUtcMs = Date.UTC(pt.getFullYear(), pt.getMonth(), pt.getDate()) - offsetMs;
  return new Date(ptMidnightUtcMs);
}

/** The next Pacific-day rollover after `now` — when the daily quota resets. */
export function nextPacificMidnight(now = new Date()): Date {
  return new Date(startOfPacificDay(now).getTime() + 24 * 60 * 60 * 1000);
}

/** "08:00 UTC" — short human label for quota reset times. */
export function utcTimeHM(d: Date): string {
  return `${d.toISOString().slice(11, 16)} UTC`;
}

/** Parse a JSON-serialized string field from the database (tolerant). */
export function parseJsonField<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "object") return value as T;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return (parsed ?? fallback) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function domainFromUrl(url: string): string {
  try {
    const withProto = url.startsWith("http") ? url : `https://${url}`;
    const hostname = new URL(withProto).hostname.toLowerCase();
    return hostname.replace(/^www\./, "");
  } catch {
    return url
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split("/")[0];
  }
}

export function titleCase(input: string): string {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function firstName(fullName: string | null | undefined): string {
  if (!fullName) return "there";
  return fullName.trim().split(/\s+/)[0] || "there";
}

export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

export function timeAgo(date: Date | string): string {
  const then = typeof date === "string" ? new Date(date) : date;
  const secs = Math.max(1, Math.floor((Date.now() - then.getTime()) / 1000));
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

/** Hard-trim an email draft to the 120-word budget, keeping whole sentences. */
export function enforceWordLimit(body: string, maxWords = 125): string {
  if (wordCount(body) <= maxWords) return body.trim();
  const sentences = body.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [body];
  const kept: string[] = [];
  let count = 0;
  for (const sentence of sentences) {
    const wc = wordCount(sentence);
    if (count + wc > maxWords - 8 && kept.length > 0) break;
    kept.push(sentence.trim());
    count += wc;
    if (count >= maxWords - 8) break;
  }
  return (kept.length > 0 ? kept.join(" ") : sentences[0].trim()).trim();
}

/** Convert a plain-text outreach body to clean HTML: every paragraph gets
 *  real spacing, single line breaks become <br>, and the final line — the
 *  sender's sign-off name — is bolded. */
export function emailBodyToHtml(text: string): string {
  const esc = (t: string) =>
    t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lines = text.split(/\r?\n/);
  let lastIdx = lines.length - 1;
  while (lastIdx >= 0 && !lines[lastIdx].trim()) lastIdx--;
  const paras: string[] = [];
  let cur: string[] = [];
  const flush = () => {
    if (cur.length > 0) {
      paras.push(cur.join("<br>"));
      cur = [];
    }
  };
  lines.forEach((line, i) => {
    if (!line.trim()) {
      flush();
      return;
    }
    const content = esc(line.trim());
    cur.push(i === lastIdx ? `<strong>${content}</strong>` : content);
  });
  flush();
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#1f2937">${paras
    .map((p) => `<p style="margin:0 0 14px 0">${p}</p>`)
    .join("")}</div>`;
}
