import { apiError, ok } from "@/lib/api";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

type ListedModel = {
  name?: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
};

/** Session-gated: list the models this API key can actually call. */
export async function GET() {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${env.geminiApiKey}`,
      { signal: AbortSignal.timeout(10_000) },
    );
    if (!res.ok) throw new Error(`Model list request failed (${res.status})`);
    const data = (await res.json()) as { models?: ListedModel[] };
    const models = (data.models ?? [])
      .map((m) => ({
        id: (m.name ?? "").replace(/^models\//, ""),
        display: m.displayName ?? "",
        canGenerate: (m.supportedGenerationMethods ?? []).includes("generateContent"),
      }))
      .filter((m) => m.canGenerate);
    return ok({ count: models.length, models });
  } catch (err) {
    return apiError(err);
  }
}
