import { GoogleGenAI } from "@google/genai";
import { acquireAiSlot } from "@/lib/ai/rate-limiter";
import { logAiUsage } from "@/lib/ai/usage";
import { errorMessage, isRateLimitError, parseJsonLoose } from "@/lib/ai/parse";
import type { AIProvider, GenerateJSONRequest, GenerateJSONResult } from "@/lib/ai/types";
import { estimateTokens, sleep } from "@/lib/utils";

const MAX_ATTEMPTS = 5;

/**
 * Gemini provider built on the official @google/genai SDK, tuned for the
 * FREE TIER: every call goes through the shared rate limiter, and HTTP 429 /
 * RESOURCE_EXHAUSTED responses are retried with exponential backoff.
 */
export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  private client: GoogleGenAI;

  constructor(apiKey: string, private model: string) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async generateJSON<T>(req: GenerateJSONRequest): Promise<GenerateJSONResult<T>> {
    const started = Date.now();
    let lastError: unknown;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      try {
        await acquireAiSlot();
        const response = await this.client.models.generateContent({
          model: this.model,
          contents: req.prompt,
          config: {
            systemInstruction: req.system || undefined,
            temperature: req.temperature ?? 0.4,
            responseMimeType: "application/json",
            maxOutputTokens: req.maxOutputTokens ?? 2048,
          },
        });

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

        await logAiUsage({
          model: this.model,
          operation: req.task,
          tokensEstimate: tokens,
          status: "OK",
          latencyMs: Date.now() - started,
        });

        return { data, model: this.model, tokensUsed: tokens };
      } catch (err) {
        lastError = err;
        const rateLimited = isRateLimitError(err);
        await logAiUsage({
          model: this.model,
          operation: req.task,
          tokensEstimate: 0,
          status: rateLimited ? "RATE_LIMITED" : "ERROR",
          error: errorMessage(err),
          latencyMs: Date.now() - started,
        });
        if (!rateLimited || attempt === MAX_ATTEMPTS - 1) break;
        // Exponential backoff: 2s, 4s, 8s, 16s (+ jitter)
        await sleep(2 ** (attempt + 1) * 1000 + Math.random() * 800);
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
}
