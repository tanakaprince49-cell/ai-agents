export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Deterministic 32-bit hash — used by the mock provider for stable output. */
export function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function startOfLocalDay(now = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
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
