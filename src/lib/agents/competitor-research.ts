import { env } from "@/lib/env";
import { db } from "@/lib/db";
import { getWorkspaceSettings } from "@/lib/workspace";
import { recordAgentRun } from "@/lib/agents/run-log";

export type CompetitorHit = { title: string; link: string; snippet: string };
export type CompetitorReport = { name: string; hits: CompetitorHit[] };

const MAX_COMPETITORS = 5;

/**
 * Competitor Research agent — scans the web each morning for the competitor
 * names saved in Settings and captures the freshest results. Deterministic
 * search only (no AI quota burned); results land in the run log and on the
 * dashboard.
 */
export async function runCompetitorResearch(workspaceId: string) {
  const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const competitors = (getWorkspaceSettings(ws).competitors ?? [])
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, MAX_COMPETITORS);

  if (competitors.length === 0) {
    await recordAgentRun(workspaceId, {
      agent: "COMPETITOR_RESEARCH",
      kind: "daily_scan",
      status: "SKIPPED",
      summary: "No competitors tracked yet — add competitor names in Settings.",
    });
    return { tracked: 0, results: [] as CompetitorReport[] };
  }
  if (!env.serperApiKey) {
    await recordAgentRun(workspaceId, {
      agent: "COMPETITOR_RESEARCH",
      kind: "daily_scan",
      status: "SKIPPED",
      summary: "Web search provider not configured — scan skipped.",
    });
    return { tracked: 0, results: [] as CompetitorReport[] };
  }

  const results: CompetitorReport[] = [];
  for (const name of competitors) {
    try {
      const res = await fetch("https://google.serper.dev/search", {
        method: "POST",
        headers: { "X-API-KEY": env.serperApiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ q: name, num: 5 }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        organic?: { title?: string; link?: string; snippet?: string }[];
      };
      const hits = (json.organic ?? [])
        .filter((o) => o.title && o.link)
        .slice(0, 3)
        .map((o) => ({
          title: String(o.title).slice(0, 160),
          link: String(o.link).slice(0, 400),
          snippet: String(o.snippet ?? "").slice(0, 240),
        }));
      results.push({ name, hits });
    } catch {
      // One competitor failing must not sink the whole scan.
    }
  }

  const total = results.reduce((acc, r) => acc + r.hits.length, 0);
  await recordAgentRun(workspaceId, {
    agent: "COMPETITOR_RESEARCH",
    kind: "daily_scan",
    status: results.length > 0 ? "OK" : "ERROR",
    summary:
      results.length > 0
        ? `Scanned ${results.length} competitor${results.length === 1 ? "" : "s"} — ${total} fresh result${total === 1 ? "" : "s"} captured.`
        : "Scan failed for all tracked competitors — will retry tomorrow.",
    data: { competitors: results },
  });
  return { tracked: results.length, results };
}
