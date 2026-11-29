import { GoogleGenAI } from "@google/genai";
import {
  acquireAiSlot,
  QuotaExhaustedError,
  RateLimitExceededError,
  tripQuotaCircuit,
} from "@/lib/ai/rate-limiter";
import { logAiUsage } from "@/lib/ai/usage";
import {
  errorMessage,
  isDailyQuotaError,
  isRateLimitError,
  parseJsonLoose,
  parseRetryAfterMs,
} from "@/lib/ai/parse";
import type { AIProvider, GenerateJSONRequest, GenerateJSONResult } from "@/lib/ai/types";
import { estimateTokens, nextPacificMidnight, sleep, utcTimeHM } from "@/lib/utils";

/**
 * TOKEN CONSERVATION CONTRACT (free tier = ~20 requests/day per API key):
 *
 * 1. MAX_PROMPT_CHARS is a hard input ceiling — oversized prompts are refused
 *    BEFORE any API call. Every internal call site truncates first, so hitting
 *    this means a bug; failing fast beats silently burning tokens.
 * 2. MAX_BILLABLE_ATTEMPTS = 2 — one try + one retry. Every attempt consumes
 *    daily quota, so the old 6-attempt loop could vaporize 30% of a day's
 *    budget on a single click.
 * 3. A DAILY-quota 429 trips the circuit breaker and is never retried.
 * 4. Our own limiter rejections are rethrown unlogged — they never reached
 *    Google, so they must not count against the budget.
 */
const MAX_BILLABLE_ATTEMPTS = 2;
const MAX_PROMPT_CHARS = 12_000;
/** Per-attempt ceiling; the 45s hard budget in the loop is the real guard.
 *  Overloaded models hang before failing, so don't cut them off early. */
const PER_ATTEMPT_TIMEOUT_MS = [25_000, 20_000];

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
// Current generation first (Gemini 4 Hydrogen, Nov 2026), then the 3.x
// flash tiers and aliases as independent capacity buckets. Google's 404
// messages name successors when a generation retires; discovery covers the
// rest automatically.
const MODEL_FALLBACKS = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-flash-latest",
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
];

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

export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  private client: GoogleGenAI;
  private activeModel: string | null = null;

  constructor(private apiKey: string, private model: string) {
    this.client = new GoogleGenAI({ apiKey });
  }

  private modelCandidates(): string[] {
    const pinned = this.activeModel ?? this.model;
    return [pinned, ...MODEL_FALLBACKS.filter((m) => m !== pinned)];
  }

  /** Ask the API key which flash-class models it can actually call right now
   *  (stable tier first, lite last, newest first inside each tier). */
  private async discoverFlashModels(): Promise<string[]> {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${this.apiKey}`,
        { signal: AbortSignal.timeout(8_000) },
      );
      if (!res.ok) return [];
      const data = (await res.json()) as {
        models?: { name?: string; supportedGenerationMethods?: string[] }[];
      };
      const names = (data.models ?? [])
        .filter(
          (m) =>
            typeof m.name === "string" &&
            (m.supportedGenerationMethods ?? []).includes("generateContent") &&
            /flash|hydrogen/i.test(m.name ?? ""),
        )
        .map((m) => (m.name as string).replace(/^models\//, ""));
      const lite = (n: string) => (n.includes("lite") ? 1 : 0);
      return names.sort((a, b) => lite(a) - lite(b) || b.localeCompare(a)).slice(0, 4);
    } catch {
      return [];
    }
  }

  async generateJSON<T>(req: GenerateJSONRequest): Promise<GenerateJSONResult<T>> {
    if (!req.prompt || !req.prompt.trim()) {
      throw new Error("AI input guard: empty prompt — refusing to call Google.");
    }
    if (req.prompt.length > MAX_PROMPT_CHARS) {
      throw new Error(
        `AI input guard: prompt is ${req.prompt.length} chars (limit ${MAX_PROMPT_CHARS}). Input was rejected before any API call, so no quota was spent.`,
      );
    }

    const started = Date.now();
    let lastError: unknown;
    const candidates = this.modelCandidates();
    let candidateIndex = 0;
    let billableAttempts = 0;
    let rateLimitRetried = false;
    let transientRetried = false;
    let discovered = false;

    for (;;) {
      // Hard time budget: walks/waits/retries must never exceed the
      // serverless window — fail fast with the last real error, not a 504.
      if (billableAttempts > 0 && Date.now() - started > 45_000) break;
      const model = candidates[candidateIndex];
      try {
        // First attempt may wait up to 5s for a per-minute slot; the retry
        // gets only 2s so the pair stays inside the serverless budget.
        await acquireAiSlot(billableAttempts === 0 ? 5_000 : 2_000, req.workspaceId);
        billableAttempts++;
        const timeout =
          PER_ATTEMPT_TIMEOUT_MS[Math.min(billableAttempts - 1, PER_ATTEMPT_TIMEOUT_MS.length - 1)];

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
          timeout,
          "Gemini request",
        );

        let text = "";
        try {
          text = response.text ?? "";
        } catch {
          text = "";
        }
        if (!text.trim()) throw new Error("Max AI returned an empty response — please try again.");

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
          workspaceId: req.workspaceId ?? null,
        });

        return { data, model, tokensUsed: tokens };
      } catch (err) {
        lastError = err;

        // Our own budget guards fired BEFORE any Google request — rethrow
        // untouched (never retried, never logged as usage: nothing was spent).
        if (err instanceof RateLimitExceededError) throw err;

        const moreModels = candidateIndex < candidates.length - 1;
        const timedOut = /timed out/i.test(errorMessage(err));
        const modelGone = isModelUnavailable(err) && moreModels;
        await logAiUsage({
          model,
          operation: req.task,
          tokensEstimate: 0,
          status: isRateLimitError(err) ? "RATE_LIMITED" : "ERROR",
          error: errorMessage(err).slice(0, 500),
          latencyMs: Date.now() - started,
          workspaceId: req.workspaceId ?? null,
        });

        // Walk to the next model — free and instant — when this one is gone
        // (404), its capacity bucket is full (429/503 "high demand" — Google
        // meters limits PER MODEL), or it is hanging (timeout = deep
        // congestion). Rejections are never billed, so walking costs nothing.
        if ((modelGone || isRateLimitError(err) || timedOut) && moreModels) {
          candidateIndex++;
          continue;
        }

        // Every known model retired? Ask the key itself what it can use —
        // Google rotates model generations without warning (2.x -> 3.x).
        // Discovery is cached per call and the budget guard keeps it bounded.
        if (!moreModels && !discovered) {
          discovered = true;
          const live = await this.discoverFlashModels();
          const fresh = live.filter((m) => !candidates.includes(m));
          if (fresh.length > 0) {
            candidates.push(...fresh);
            continue;
          }
        }

        // DAILY quota exhausted on the LAST available model: trip the circuit
        // so every later call fails fast, and surface a clean reset-time
        // message instead of Google's raw JSON blob.
        if (isDailyQuotaError(err)) {
          const retryMs = parseRetryAfterMs(err);
          const until = retryMs ? new Date(Date.now() + retryMs) : nextPacificMidnight();
          await tripQuotaCircuit(until, "google_daily_quota");
          throw new QuotaExhaustedError(
            `The daily AI quota is exhausted — the engine resumes at ${utcTimeHM(until)}. Nothing further will be sent until then, so no tokens are wasted. Your campaigns pick up automatically after the reset.`,
            until,
          );
        }

        // Per-minute 429/503 on the LAST model in the chain: the rejection
        // carries Google's retryDelay and is never billed — wait out the
        // window ONCE (capped to stay inside the serverless budget).
        if (isRateLimitError(err)) {
          if (!rateLimitRetried) {
            const waitMs = parseRetryAfterMs(err) ?? 25_000;
            if (waitMs <= 35_000) {
              rateLimitRetried = true;
              await sleep(waitMs + 500 + Math.random() * 500);
              continue;
            }
          }
          break;
        }

        // Other transient errors (empty/non-JSON output, network): ONE retry
        // max, independent of model walks — walks are free, retries are not.
        if (!transientRetried) {
          transientRetried = true;
          await sleep(2_000 + Math.random() * 600);
          continue;
        }
        break;
      }
    }

    if (isRateLimitError(lastError)) {
      throw new RateLimitExceededError(
        "Max AI is busy right now — wait about a minute and try again.",
      );
    }
    // Never leak raw provider errors (they can name the vendor or dump JSON).
    console.error("[ai] unrecoverable:", lastError);
    throw new Error("Max AI could not complete that request — please try again in a moment.");
  }
}
