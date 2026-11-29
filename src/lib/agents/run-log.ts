import { db } from "@/lib/db";
import {
  getWorkspaceSettings,
  type AgentName,
  type AgentRunEntry,
  type WorkspaceSettings,
} from "@/lib/workspace";

/** Keep the rolling log small — settings is a JSON column. */
const MAX_RUNS = 60;

/** Append one agent run to the workspace's rolling log. Callers run agents
 *  sequentially per workspace, so the read-modify-write here is race-free. */
export async function recordAgentRun(
  workspaceId: string,
  entry: Omit<AgentRunEntry, "id" | "createdAt">,
): Promise<AgentRunEntry> {
  const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const settings = getWorkspaceSettings(ws);
  const full: AgentRunEntry = {
    id: Math.random().toString(36).slice(2, 10),
    createdAt: new Date().toISOString(),
    ...entry,
  };
  const agentRuns = [...(settings.agentRuns ?? []), full].slice(-MAX_RUNS);
  await db.workspace.update({
    where: { id: workspaceId },
    data: { settings: JSON.stringify({ ...settings, agentRuns }) },
  });
  return full;
}

/** Latest run per agent + the most recent runs overall (newest first). */
export function summarizeAgentRuns(settings: WorkspaceSettings) {
  const runs = settings.agentRuns ?? [];
  const latest: Record<AgentName, AgentRunEntry | null> = {
    ORCHESTRATOR: null,
    COMPETITOR_RESEARCH: null,
    EMAIL_OUTREACH: null,
  };
  for (const run of runs) {
    if (!latest[run.agent]) latest[run.agent] = run;
    // runs are oldest→newest; keep walking so the LAST occurrence wins
    else if (run.createdAt > (latest[run.agent]?.createdAt ?? "")) latest[run.agent] = run;
  }
  return { latest, recent: runs.slice(-6).reverse() };
}
