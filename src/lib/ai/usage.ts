import { db } from "@/lib/db";
import { estimateTokens } from "@/lib/utils";
import type { AiTask } from "@/lib/ai/types";

export async function logAiUsage(entry: {
  model: string;
  operation: AiTask | string;
  tokensEstimate: number;
  status: "OK" | "RATE_LIMITED" | "ERROR";
  error?: string;
  latencyMs?: number;
  workspaceId?: string | null;
  provider?: string;
}) {
  try {
    await db.aIUsageLog.create({
      data: {
        provider: entry.provider ?? "gemini",
        model: entry.model,
        operation: entry.operation,
        tokensEstimate: entry.tokensEstimate || estimateTokens(entry.operation),
        status: entry.status,
        error: entry.error ?? null,
        latencyMs: entry.latencyMs ?? null,
        workspaceId: entry.workspaceId ?? null,
      },
    });
  } catch {
    // never let usage logging break the pipeline
  }
}
