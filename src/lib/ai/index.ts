import { IntentCategory } from "@/lib/enums";
import { env } from "@/lib/env";
import { FailoverProvider } from "@/lib/ai/failover-provider";
import { GeminiProvider } from "@/lib/ai/gemini-provider";
import { GroqProvider } from "@/lib/ai/groq-provider";
import { getAiUsageToday } from "@/lib/ai/rate-limiter";
import {
  INTENT_CATEGORIES,
  type AIProvider,
  type DraftLeadInput,
  type DraftOutput,
  type IcpExtraction,
  type ProspectScoreInput,
  type ReplyClassification,
  type ScoreOutput,
} from "@/lib/ai/types";
import { enforceWordLimit, titleCase, truncate } from "@/lib/utils";

let providerInstance: AIProvider | null = null;

export function getAiProvider(): AIProvider {
  if (providerInstance) return providerInstance;
  const providers: AIProvider[] = [];
  // Primary: the high-throughput engine (free tier dwarfs the backup's).
  if (env.groqApiKey) providers.push(new GroqProvider(env.groqApiKey, env.groqModel));
  // Backup: walks its own model chain when the primary is out of capacity.
  if (env.geminiApiKey) providers.push(new GeminiProvider(env.geminiApiKey, env.geminiModel));
  if (providers.length === 0) {
    throw new Error(
      "The AI engine is not configured yet — the site owner needs to add the AI API key to the server environment variables.",
    );
  }
  providerInstance =
    providers.length === 1 ? providers[0] : new FailoverProvider(providers);
  return providerInstance;
}

const SYSTEM_BASE =
  "You are an expert B2B lead-generation operator. You always answer with STRICT, valid JSON only — no prose, no markdown fences, no commentary.";

function jsonShapeHint(shape: string): string {
  return `\nRespond with JSON exactly in this shape:\n${shape}`;
}

// ── Stage 1: ICP extraction ───────────────────────────────────────────────────

export async function extractIcp(input: {
  businessName: string;
  websiteText: string;
  location?: string;
  niche?: string;
  workspaceId?: string | null;
}): Promise<IcpExtraction> {
  const provider = getAiProvider();
  const prompt = `Analyze this business and design its outbound lead-generation strategy.

BUSINESS: ${input.businessName}
WEBSITE CONTENT (may be a founder description if scraping was unavailable):
"""
${truncate(input.websiteText, 2400)}
"""
TARGET LOCATION: ${input.location || "any"}
TARGET NICHE: ${input.niche || "infer from the content"}

Tasks:
1. Summarize the offer in 1-2 sentences (offerSummary) and craft a crisp valueProposition.
2. Define the Ideal Customer Profile (ICP): industries, typical company size, geographies, top 3-5 pain points, and 4-6 concrete BUYING SIGNALS that indicate a business is ready to buy now (e.g. "hiring for a role", "no website / outdated website", "bad recent reviews", "recently opened a location").
3. Write 6-8 web search queries that surface businesses showing those buying signals, each including the target location. Queries must be specific enough for a search engine (e.g. "plumber Austin TX hiring office manager"). CRITICAL: queries must surface businesses' OWN websites (their homepage, blog, or about page) — NEVER use site: operators and NEVER aim queries at LinkedIn, Twitter/X, Facebook, Reddit, job boards (Indeed, Glassdoor, ZipRecruiter...), or directories (Yelp, YellowPages...). Results from those platforms have no usable contact email and are automatically discarded.${jsonShapeHint(`{"offerSummary":"...","valueProposition":"...","icp":{"industries":["..."],"companySize":"...","geographies":["..."],"painPoints":["..."],"buyingSignals":["..."]},"searchQueries":["...", "..."]}`)}`;

  const res = await provider.generateJSON<IcpExtraction>({
    task: "extract_icp",
    system: SYSTEM_BASE,
    prompt,
    temperature: 0.5,
    maxOutputTokens: 8192,
    workspaceId: input.workspaceId,
  });

  const d = res.data;
  return {
    offerSummary: d.offerSummary || `${input.businessName} helps customers grow.`,
    valueProposition: d.valueProposition || "",
    icp: {
      industries: d.icp?.industries ?? [],
      companySize: d.icp?.companySize ?? "",
      geographies: d.icp?.geographies ?? (input.location ? [input.location] : []),
      painPoints: d.icp?.painPoints ?? [],
      buyingSignals: d.icp?.buyingSignals ?? [],
    },
    searchQueries: (d.searchQueries ?? []).filter((q) => typeof q === "string").slice(0, 10),
  };
}

// ── Stage 1b: Batched prospect scoring (5-10 prospects per call) ─────────────

export async function scoreProspects(input: {
  icpSummary: string;
  prospects: ProspectScoreInput[];
  threshold: number;
  workspaceId?: string | null;
}): Promise<ScoreOutput[]> {
  const provider = getAiProvider();
  const shape = `{"results":[{"id":"<prospect id>","fitScore":<0-100 integer>,"qualified":<true|false>,"buyingSignal":"<the strongest concrete buying trigger observed>","reason":"<one sentence>"}]}`;

  const prompt = `Score each prospect 0-100 against this Ideal Customer Profile, and decide if they are qualified to receive outreach (qualified = fitScore >= ${input.threshold}).

ICP / OFFER:
"""
${truncate(input.icpSummary, 2000)}
"""

PROSPECTS (JSON):
${JSON.stringify(
  input.prospects.map((p) => ({
    id: p.id,
    companyName: p.companyName,
    domain: p.domain,
    snippet: truncate(p.snippet, 300),
    observedSignal: p.signalEvidence ?? null,
  })),
  null,
  1,
)}

Rules:
- fitScore must reflect BOTH ICP fit AND strength of the buying signal.
- buyingSignal must reference the concrete observed trigger (never generic fluff). If none observed, say "No clear buying signal observed".
- qualified = fitScore >= ${input.threshold}.
- Return one result per prospect, same ids.${jsonShapeHint(shape)}`;

  const res = await provider.generateJSON<{ results: ScoreOutput[] }>({
    task: "score_prospects",
    system: SYSTEM_BASE,
    prompt,
    temperature: 0.2,
    maxOutputTokens: 4096,
    workspaceId: input.workspaceId,
  });

  const byId = new Map<string, ScoreOutput>();
  for (const r of res.data.results ?? []) {
    if (r && typeof r.id === "string") byId.set(r.id, r);
  }
  // Guarantee 1:1 alignment with inputs even if the model drops one.
  return input.prospects.map((p, i) => {
    const r = byId.get(p.id);
    const fallback: ScoreOutput = {
      id: p.id,
      fitScore: 50,
      qualified: false,
      buyingSignal: p.signalEvidence ?? "No clear buying signal observed",
      reason: "Model omitted this prospect; defaulted to unqualified.",
    };
    const out = r ?? fallback;
    return {
      ...out,
      fitScore: Math.max(0, Math.min(100, Math.round(Number(out.fitScore) || 0))),
      qualified: out.qualified === true,
      buyingSignal: out.buyingSignal || fallback.buyingSignal,
      reason: out.reason || "",
      // preserve order
      id: input.prospects[i].id,
    };
  });
}

// ── Stage 3: Short personalized outreach (<120 words, batched) ───────────────

export async function draftEmails(input: {
  offerSummary: string;
  valueProposition?: string;
  senderName?: string;
  senderCompany?: string;
  leads: DraftLeadInput[];
  workspaceId?: string | null;
}): Promise<DraftOutput[]> {
  if (input.leads.length === 0) return [];
  const provider = getAiProvider();
  const shape = `{"results":[{"id":"<lead id>","subject":"<interesting 4-8 word headline>","body":"<plain text email, STRICTLY under 120 words>"}]}`;

  const prompt = `Draft a short personalized cold email for EACH lead below.

OUR OFFER: ${truncate(input.offerSummary, 600)}
VALUE PROP: ${truncate(input.valueProposition ?? "", 300)}
SENDER: ${input.senderName ?? "the founder"}${input.senderCompany ? ` at ${input.senderCompany}` : ""}

LEADS (JSON):
${JSON.stringify(
  input.leads.map((l) => ({
    id: l.id,
    company: l.companyName,
    name: l.contactName ?? null,
    domain: l.domain ?? null,
    buyingSignal: l.buyingSignal ?? null,
  })),
  null,
  1,
)}

STRICT RULES for every email:
1. UNDER 110 WORDS. Short means short.
2. SUBJECT: an interesting headline that makes them want to open — reference their specific situation or signal, spark curiosity, never clickbait and never generic. BAD: "Quick question" or "Hello". GOOD: "Your cofounder post caught my eye" or "Saw the new San Francisco role".
3. GREETING: open with the lead's REAL first name exactly as it appears in the data — "Hi <first name>" on its own line. If the lead has no name use "Hi there". NEVER invent a name. NEVER use placeholders like [Name].
4. HOOK (first sentence): name their company and reference their exact buying signal — what you saw and why it caught your eye. Be specific and concrete. Never "I hope this finds you well" or any generic opener.
5. BODY: 2-3 short sentences tying that exact signal to our offer. Real details from the lead data only. No feature dumps. No vague claims.
6. CTA: ONE low-friction question e.g. "Worth a quick 5-minute chat this week?"
7. SIGN-OFF: the last line is the sender's name exactly as given in SENDER.
8. SPACING: put a BLANK LINE between every block — greeting then blank line then hook then blank line then body then blank line then CTA then blank line then sign-off. The email must read airy never cramped.
9. ABSOLUTE STYLE RULE: NEVER use a comma anywhere. NEVER use a dash of any kind (no hyphen no en dash no em dash). Write short clean sentences separated by full stops only. This rule is absolute and applies to the subject line too.
10. NEVER add an unsubscribe line, opt-out note, or P.S. of any kind. The sign-off is the end of the email.${jsonShapeHint(shape)}`;

  const res = await provider.generateJSON<{ results: DraftOutput[] }>({
    task: "draft_emails",
    system: SYSTEM_BASE,
    prompt,
    temperature: 0.7,
    maxOutputTokens: 8192,
    workspaceId: input.workspaceId,
  });

  const byId = new Map<string, DraftOutput>();
  for (const r of res.data.results ?? []) if (r?.id) byId.set(r.id, r);

  return input.leads.map((lead) => {
    const r = byId.get(lead.id);
    let body = (r?.body ?? "").trim();
    if (!body) {
      body = `Hi ${lead.contactName ? lead.contactName.split(/\s+/)[0] : "there"},\n\n${input.offerSummary}\n\nWorth a quick 5-minute chat this week?`;
    }
    body = enforceWordLimit(body);
    return {
      id: lead.id,
      subject: sanitizeStyle((r?.subject ?? `Quick idea for ${lead.companyName}`).trim().slice(0, 120)),
      body: sanitizeStyle(body),
    };
  });
}

/**
 * House style enforcer: no commas and no dashes anywhere — short sentences
 * joined by full stops. The model is instructed first; this is the backstop
 * so the rule holds even when the model slips.
 */
export function sanitizeStyle(text: string): string {
  const t = text
    .replace(/\r\n/g, "\n")
    .replace(/\s*[—–]\s*/g, ". ") // em/en dashes
    .replace(/\s+-\s+/g, ". ") // spaced hyphens
    .replace(/,(?=\n|$)/gm, "") // trailing comma on a line (greetings)
    .replace(/,(?=\s)/g, ". ") // mid-sentence commas become full stops
    .replace(/\.\s*\.\s*/g, ". ") // ".."-style accidents
    .replace(/ +\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  // Capitalize the letter following each full stop we introduced
  return t.replace(/(\.\s+)([a-z])/g, (_m, p1: string, p2: string) => p1 + p2.toUpperCase());
}

// ── Stage 4: Reply intent classification ─────────────────────────────────────

export async function classifyReply(input: {
  outboundSubject: string;
  outboundBody: string;
  replyFrom: string;
  replySubject: string;
  replyText: string;
  hint?: string;
  workspaceId?: string | null;
  /** Owner's booking link — the AI includes it when proposing next steps. */
  schedulingLink?: string | null;
}): Promise<ReplyClassification> {
  const provider = getAiProvider();
  const prompt = `Classify this reply to a cold outreach email into exactly ONE category:
${INTENT_CATEGORIES.map((c) => `- ${c}`).join("\n")}

Definitions:
- POSITIVE_INTEREST: wants info, pricing, or a meeting — any clear buying intent.
- OBJECTION_OR_QUESTION: asks a question, hesitates, or raises a concern.
- TIMING_LATER: explicitly "not now", asks to follow up later.
- UNSUBSCRIBE_OPT_OUT: asks to stop being contacted (any wording).
- BOUNCE_OR_OOO: automated delivery failure or out-of-office notice.

ORIGINAL EMAIL:
Subject: ${input.outboundSubject}
Body:
"""
${truncate(input.outboundBody, 900)}
"""

REPLY:
From: ${input.replyFrom}
Subject: ${input.replySubject}
"""
${truncate(input.replyText, 1500)}
"""

Also write: (a) a 1-2 sentence summary for the business owner, (b) a short human suggested reply (under 80 words) — for POSITIVE_INTEREST propose specific next steps; for UNSUBSCRIBE_OPT_OUT confirm removal, no selling.${input.schedulingLink ? ` The sender's scheduling link is ${input.schedulingLink} — for POSITIVE_INTEREST, end the suggested reply by offering a call and include this exact link as the way to book it.` : ""}${jsonShapeHint(
    `{"intentCategory":"<one of the categories>","summary":"...","suggestedReply":"..."}`,
  )}`;

  const res = await provider.generateJSON<ReplyClassification>({
    task: "classify_reply",
    system: SYSTEM_BASE,
    prompt,
    temperature: 0.2,
    maxOutputTokens: 4096,
    workspaceId: input.workspaceId,
  });

  const d = res.data;
  const category = INTENT_CATEGORIES.includes(d.intentCategory)
    ? d.intentCategory
    : IntentCategory.UNKNOWN;
  return {
    intentCategory: category,
    summary: d.summary || "Reply received and classified.",
    suggestedReply: (d.suggestedReply ?? "").trim(),
  };
}

// ── Convenience passthroughs ──────────────────────────────────────────────────

export {
  getAiUsageToday,
  getQuotaBlock,
  QuotaExhaustedError,
  RateLimitExceededError,
} from "@/lib/ai/rate-limiter";
export { INTENT_CATEGORIES } from "@/lib/ai/types";
export type {
  AIProvider,
  DraftLeadInput,
  DraftOutput,
  IcpExtraction,
  ProspectScoreInput,
  ReplyClassification,
  ScoreOutput,
} from "@/lib/ai/types";
