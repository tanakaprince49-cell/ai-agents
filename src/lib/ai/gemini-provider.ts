import { GoogleGenAI } from "@google/genai";
import { acquireAiSlot } from "@/lib/ai/rate-limiter";
import { logAiUsage } from "@/lib/ai/usage";
import { errorMessage, isRateLimitError, parseJsonLoose } from "@/lib/ai/parse";
import type { AIProvider, GenerateJSONRequest, GenerateJSONResult } from "@/lib/ai/types";
import { estimateTokens, sleep } from "@/lib/utils";

const MAX_ATTEMPTS = 3;
/** A single Gemini API call may never exceed this — an unbounded SDK call is
 *  what turns a slow Google response into a Vercel 504. 45s still fits inside
 *  the 60s route budget (≤10s parallel scrape + ≤5s limiter wait + this call)
 *  while absorbing free-tier queueing on Google's side. */
const CALL_TIMEOUT_MS = 30_000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms),
    ),
  ]);
}

/**
 * Model fallback chain. Google retires Flash models periodically (e.g.
 * gemini-2.5-flash became unavailable to new API keys in late 2026). If the
 * configured model returns NOT_FOUND, the provider walks this list and pins
 * the first model that works for the lifetime of the process.
 */
const MODEL_FALLBACKS = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash"];

function isModelUnavailable(err: unknown): boolean {
  const text = `${(err as { message?: string })?.message ?? ""}`.toLowerCase();
  return (
    text.includes("not_found") ||
    text.includes("no longer available") ||
    text.includes("is not available") ||
    text.includes("does not exist") ||
    text.includes("not found for api version")
  );
}

/**
 * Gemini provider built on the official @google/genai SDK, tuned for the
 * FREE TIER: every call goes through the shared rate limiter, and HTTP 429 /
 * RESOURCE_EXHAUSTED responses are retried with exponential backoff.
 */
export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  private client: GoogleGenAI;
  private activeModel: string | null = null;

  constructor(apiKey: string, private model: string) {
    this.client = new GoogleGenAI({ apiKey });
  }

  private modelCandidates(): string[] {
    const pinned = this.activeModel ?? this.model;
    return [pinned, ...MODEL_FALLBACKS.filter((m) => m !== pinned)];
  }

  async generateJSON<T>(req: GenerateJSONRequest): Promise<GenerateJSONResult<T>> {
    const started = Date.now();
    let lastError: unknown;
    const candidates = this.modelCandidates();
    let candidateIndex = 0;
    const totalAttempts = MAX_ATTEMPTS + candidates.length;

    for (let attempt = 0; attempt < totalAttempts; attempt++) {
      const model = candidates[candidateIndex];
      try {
        await acquireAiSlot();
        const response = await withTimeout(
          this.client.models.generateContent({
            model,
            contents: req.prompt,
            config: {
              systemInstruction: req.system || undefined,
              temperature: req.temperature ?? 0.4,
              responseMimeType: "application/json",
              maxOutputTokens: req.maxOutputTokens ?? 2048,
            },
          }),
          CALL_TIMEOUT_MS,
          "Gemini request",
        );

        let text = "";
        try {
          text = response.text ?? "";
        } catch {
          text = "";
        }
        if (!text.trim()) throw new Error("Empty response from Gemini");

        const data = parseJsonLoose<T>(text);
        const tokens =
          (response.usageMetadata?.totalTokenCount as number | undefined) ??
          estimateTokens(req.prompt + text);

        // Pin the working model for all subsequent calls.
        this.activeModel = model;
        if (model !== this.model) {
          console.warn(`[gemini] configured model "${this.model}" unavailable — using "${model}"`);
        }

        await logAiUsage({
          model,
          operation: req.task,
          tokensEstimate: tokens,
          status: "OK",
          latencyMs: Date.now() - started,
        });

        return { data, model, tokensUsed: tokens };
      } catch (err) {
        lastError = err;
        const modelGone = isModelUnavailable(err) && candidateIndex < candidates.length - 1;
        await logAiUsage({
          model,
          operation: req.task,
          tokensEstimate: 0,
          status: modelGone ? "ERROR" : isRateLimitError(err) ? "RATE_LIMITED" : "ERROR",
          error: errorMessage(err),
          latencyMs: Date.now() - started,
        });
        if (modelGone) {
          candidateIndex++;
          continue; // try the next model in the chain immediately
        }
        const rateLimited = isRateLimitError(err);
        if (!rateLimited || attempt >= totalAttempts - 1) break;
        // Exponential backoff capped at 4s so requests stay within the
        // serverless function budget instead of dying on a gateway timeout.
        await sleep(Math.min(2 ** (attempt + 1) * 1000, 4_000) + Math.random() * 800);
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error(String(lastError));
  }
}
