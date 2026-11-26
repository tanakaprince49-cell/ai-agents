/** Tolerant JSON extraction from LLM output: strips code fences, finds the
 *  outermost object/array, and repairs trailing commas before parsing. */
export function parseJsonLoose<T>(raw: string): T {
  let text = (raw ?? "").trim();

  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const firstObj = text.indexOf("{");
  const firstArr = text.indexOf("[");
  let start = -1;
  if (firstObj >= 0 && (firstArr < 0 || firstObj < firstArr)) start = firstObj;
  else if (firstArr >= 0) start = firstArr;
  if (start > 0) text = text.slice(start);

  try {
    return JSON.parse(text) as T;
  } catch {
    /* fall through to repair */
  }

  const repaired = text.replace(/,\s*([}\]])/g, "$1");
  try {
    return JSON.parse(repaired) as T;
  } catch {
    throw new Error(`AI provider returned non-JSON output: ${text.slice(0, 200)}`);
  }
}

export function isRateLimitError(err: unknown): boolean {
  const e = err as { status?: number | string; message?: string; code?: string };
  const status = Number(e?.status ?? NaN);
  if (status === 429 || status === 503) return true;
  const text = `${e?.message ?? ""} ${e?.code ?? ""}`.toLowerCase();
  return (
    text.includes("429") ||
    text.includes("resource_exhausted") ||
    text.includes("quota") ||
    text.includes("rate limit") ||
    text.includes("too many requests") ||
    text.includes("overloaded")
  );
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
