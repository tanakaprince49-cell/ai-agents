import {
  QuotaExhaustedError,
  RateLimitExceededError,
} from "@/lib/ai/rate-limiter";
import { logAiUsage } from "@/lib/ai/usage";
import type { AIProvider, GenerateJSONRequest, GenerateJSONResult } from "@/lib/ai/types";
import { estimateTokens, sleep } from "@/lib/utils";
import { parseJsonLoose } from "@/lib/ai/parse";

const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const MAX_PROMPT_CHARS = 12_000;
const PER_ATTEMPT_TIMEOUT_MS = [25_000, 20_000];

/** Backup models walked (free, instant) when the primary is over capacity. */
const MODEL_FALLBACKS = [
  "openai/gpt-oss-20b",
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
];

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function isRateLimitStatus(status: number, body: string): boolean {
  return status === 429 || (status === 503 && /rate|capacity|over/i.test(body));
}

function isDailyQuota(status: number, body: string): boolean {
  return status === 429 && /per.?day|daily|RPD|tokens per day/i.test(body);
}

/**
 * High-throughput engine used as gdeck's PRIMARY provider when GROQ_API_KEY
 * is set — its free tier dwarfs the previous one, so the daily "come back
 * tomorrow" wall effectively disappears. OpenAI-compatible chat completions,
 * JSON mode, model fallback walk, single bounded retry. Failures bubble up
 * so the failover wrapper can drop to the backup engine.
 */
export class GroqProvider implements AIProvider {
  readonly name = "groq";
  private activeModel: string | null = null;

  constructor(
    private apiKey: string,
    private model: string,
  ) {}

  private modelCandidates(): string[] {
    const pinned = this.activeModel ?? this.model;
    return [pinned, ...MODEL_FALLBACKS.filter((m) => m !== pinned)];
  }

  async generateJSON<T>(req: GenerateJSONRequest): Promise<GenerateJSONResult<T>> {
    if (!req.prompt || !req.prompt.trim()) {
      throw new Error("AI input guard: empty prompt — refusing to call the engine.");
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

    for (;;) {
      if (billableAttempts > 0 && Date.now() - started > 45_000) break;
      const model = candidates[candidateIndex];
      try {
        const timeout =
          PER_ATTEMPT_TIMEOUT_MS[Math.min(billableAttempts, PER_ATTEMPT_TIMEOUT_MS.length - 1)];
        billableAttempts++;

        const res = await withTimeout(
          fetch(ENDPOINT, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${this.apiKey}`,
            },
            body: JSON.stringify({
              model,
              messages: [
                {
                  role: "system",
                  content:
                    (req.system ? `${req.system}\n\n` : "") +
                    "Always respond with a single valid JSON object only.",
                },
                { role: "user", content: req.prompt },
              ],
              temperature: req.temperature ?? 0.4,
              max_tokens: req.maxOutputTokens ?? 2048,
              response_format: { type: "json_object" },
            }),
          }),
          timeout,
          "Engine request",
        );

        if (!res.ok) {
          const body = (await res.text().catch(() => "")).slice(0, 400);
          const err = new Error(`engine HTTP ${res.status}: ${body}`);
          (err as { status?: number }).status = res.status;
          throw err;
        }

        const json = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
          usage?: { total_tokens?: number };
        };
        const text = json.choices?.[0]?.message?.content ?? "";
        if (!text.trim()) throw new Error("Max AI returned an empty response — please try again.");

        const data = parseJsonLoose<T>(text);
        const tokens = json.usage?.total_tokens ?? estimateTokens(req.prompt + text);

        this.activeModel = model;
        await logAiUsage({
          model: `fast:${model}`,
          operation: req.task,
          tokensEstimate: tokens,
          status: "OK",
          latencyMs: Date.now() - started,
          workspaceId: req.workspaceId ?? null,
        });

        return { data, model, tokensUsed: tokens };
      } catch (err) {
        lastError = err;
        if (err instanceof RateLimitExceededError) throw err;

        const msg = errorMessage(err);
        const status = (err as { status?: number }).status ?? 0;
        const timedOut = /timed out/i.test(msg);
        const modelGone = status === 404 || /model.*(decommissioned|not found|does not exist)/i.test(msg);
        const rateLimited = isRateLimitStatus(status, msg);
        const moreModels = candidateIndex < candidates.length - 1;

        await logAiUsage({
          model: `fast:${model}`,
          operation: req.task,
          tokensEstimate: 0,
          status: rateLimited ? "RATE_LIMITED" : "ERROR",
          error: msg.slice(0, 500),
          latencyMs: Date.now() - started,
          workspaceId: req.workspaceId ?? null,
        });

        // Walk to the next model — free and instant — on 404/429/503/timeout.
        if ((modelGone || rateLimited || timedOut) && moreModels) {
          candidateIndex++;
          continue;
        }

        // Daily quota exhausted on the LAST model: surface the clean message;
        // the failover wrapper will hand off to the backup engine.
        if (isDailyQuota(status, msg)) {
          throw new QuotaExhaustedError(
            "The daily AI quota is exhausted on this engine — switching over or resuming after the reset.",
          );
        }

        // Per-minute 429 on the LAST model: wait out the window ONCE if short.
        if (rateLimited && !rateLimitRetried) {
          rateLimitRetried = true;
          await sleep(8_000 + Math.random() * 2_000);
          continue;
        }

        // Other transient errors: ONE retry max.
        if (!rateLimited && !transientRetried) {
          transientRetried = true;
          await sleep(2_000 + Math.random() * 600);
          continue;
        }
        break;
      }
    }

    if (lastError instanceof RateLimitExceededError) throw lastError;
    const lastStatus = (lastError as { status?: number } | null)?.status ?? 0;
    if (isRateLimitStatus(lastStatus, errorMessage(lastError))) {
      throw new RateLimitExceededError(
        "Max AI is busy right now — wait about a minute and try again.",
      );
    }
    console.error("[ai] engine unrecoverable:", lastError);
    throw new Error("Max AI hit an unexpected error — please try again.");
  }
}
