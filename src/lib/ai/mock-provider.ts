import { IntentCategory } from "@/lib/enums";
import { logAiUsage } from "@/lib/ai/usage";
import type { AIProvider, GenerateJSONRequest, GenerateJSONResult } from "@/lib/ai/types";
import { OPT_OUT_LINE } from "@/lib/ai/types";
import { estimateTokens, firstName, hashSeed, sleep } from "@/lib/utils";

function pick<T>(list: T[], seed: number): T {
  return list[seed % list.length];
}

type MockProspect = { id: string; companyName: string; signalEvidence?: string };
type MockDraftLead = {
  id: string;
  companyName: string;
  contactName?: string | null;
  buyingSignal?: string | null;
};
type MockIcpContext = { businessName?: string; location?: string; niche?: string };

/**
 * Deterministic offline AI provider. Makes the ENTIRE pipeline testable with
 * zero API keys and zero spend: same interfaces, same batching, plausible
 * structured outputs. Activated automatically when GEMINI_API_KEY is empty.
 */
export class MockAIProvider implements AIProvider {
  readonly name = "mock";

  async generateJSON<T>(req: GenerateJSONRequest): Promise<GenerateJSONResult<T>> {
    const data = this.build(req) as T;
    await logAiUsage({
      provider: "mock",
      model: "mock-1",
      operation: req.task,
      tokensEstimate: estimateTokens(req.prompt),
      status: "OK",
    });
    // tiny delay so the UI shows realistic in-flight states
    await sleep(250);
    return { data, model: "mock-1", tokensUsed: estimateTokens(req.prompt) };
  }

  private build(req: GenerateJSONRequest): unknown {
    switch (req.task) {
      case "extract_icp":
        return this.extractIcp((req.mockContext ?? {}) as MockIcpContext);
      case "score_prospects":
        return { results: this.score(req.mockContext as { prospects?: MockProspect[]; threshold?: number }) };
      case "draft_emails":
        return {
          results: this.draft(req.mockContext as {
            leads?: MockDraftLead[];
            offerSummary?: string;
            senderName?: string;
            senderCompany?: string;
          }),
        };
      case "classify_reply":
        return this.classify(req.mockContext as { replyText?: string; hint?: string });
      default:
        return {};
    }
  }

  private extractIcp(ctx: MockIcpContext) {
    const niche = (ctx.niche ?? "local service businesses").trim().replace(/s$/, "");
    const location = ctx.location ?? "your area";
    return {
      offerSummary: `${ctx.businessName ?? "The business"} helps ${niche} owners in ${location} win more customers with a done-for-you growth service.`,
      valueProposition: `More customers, less admin work — visible results within the first month, no long contracts.`,
      icp: {
        industries: [title(niche), `small ${niche} teams (1-20 staff)`, `independent ${niche} owners`],
        companySize: "1-20 employees, single or few locations",
        geographies: [location],
        painPoints: [
          "Missed calls and slow replies lose bookings",
          "Outdated website that converts poorly",
          "No time for marketing while running operations",
        ],
        buyingSignals: [
          "Hiring for admin/front-desk roles",
          "Poor or declining public reviews",
          "No website or a very outdated one",
          "Recently opened a new location",
        ],
      },
      searchQueries: [
        `${niche} ${location} hiring office manager`,
        `${niche} ${location} no website facebook only`,
        `${niche} ${location} bad reviews`,
        `${niche} ${location} new location opening`,
        `${niche} ${location} outdated website`,
        `${niche} ${location} new business launch`,
      ],
    };
  }

  private score(ctx: { prospects?: MockProspect[]; threshold?: number }) {
    const threshold = ctx.threshold ?? 65;
    return (ctx.prospects ?? []).map((p, i) => {
      const seed = hashSeed(p.id + p.companyName);
      let score = 58 + (seed % 36); // 58–93
      if (
        p.signalEvidence &&
        /no website|hiring|review|outdated|expansion|new location|overload|competitor/i.test(
          p.signalEvidence,
        )
      ) {
        score = Math.min(96, score + 6);
      }
      if (i % 7 === 5) score = Math.max(35, score - 25); // simulate some poor fits
      return {
        id: p.id,
        fitScore: score,
        qualified: score >= threshold,
        buyingSignal:
          p.signalEvidence ??
          pick(
            [
              "Hiring for a customer-facing role",
              "Recent reviews mention slow responses",
              "Website has not been updated in years",
              "Recently expanded to a second location",
            ],
            seed,
          ),
        reason:
          score >= threshold
            ? "Strong ICP match with an active, concrete buying signal."
            : "Weak ICP overlap or no credible buying trigger right now.",
      };
    });
  }

  private draft(ctx: {
    leads?: MockDraftLead[];
    offerSummary?: string;
    senderName?: string;
    senderCompany?: string;
  }) {
    return (ctx.leads ?? []).map((lead, i) => {
      const signal = lead.buyingSignal ?? "what you have been building";
      const subject = pick(
        [
          `Quick idea for ${lead.companyName}`,
          `Noticed something at ${lead.companyName}`,
          `${lead.companyName} — one thought`,
        ],
        i,
      );
      const offer = ctx.offerSummary ?? "We help businesses fix exactly this.";
      const body = [
        `Hi ${firstName(lead.contactName)},`,
        ``,
        `I came across ${lead.companyName} and noticed ${lower(signal)}. That usually means the right customers are trying to reach you, but some are slipping through.`,
        ``,
        `${ctx.senderCompany ? `${ctx.senderCompany} ` : ""}${offer} Most teams we work with see a difference inside the first month.`,
        ``,
        `Worth a quick 5-minute chat this week?`,
        ``,
        `— ${ctx.senderName ?? "Founder"}${ctx.senderCompany ? `, ${ctx.senderCompany}` : ""}`,
        ``,
        OPT_OUT_LINE,
      ].join("\n");
      return { id: lead.id, subject, body };
    });
  }

  private classify(ctx: { replyText?: string; hint?: string }) {
    const text = (ctx.replyText ?? "").toLowerCase();
    let intentCategory: IntentCategory;
    if (ctx.hint && (IntentCategory as Record<string, string>)[ctx.hint]) {
      intentCategory = ctx.hint as IntentCategory;
    } else if (/unsubscrib|stop|remove me|do not contact|take me off/.test(text)) {
      intentCategory = IntentCategory.UNSUBSCRIBE_OPT_OUT;
    } else if (/undeliver|delivery (failure|status)|mail delivery|out of office|automatic reply|ooo|away from/.test(text)) {
      intentCategory = IntentCategory.BOUNCE_OR_OOO;
    } else if (/not (right|a good) time|later|next (quarter|month|year)|circle back/.test(text)) {
      intentCategory = IntentCategory.TIMING_LATER;
    } else if (/(price|pricing|cost|interested|sounds good|yes|sure|call|meeting|book|schedule|tell me more|how does|available)/.test(text)) {
      intentCategory = IntentCategory.POSITIVE_INTEREST;
    } else {
      intentCategory = IntentCategory.OBJECTION_OR_QUESTION;
    }
    return {
      intentCategory,
      summary:
        intentCategory === IntentCategory.POSITIVE_INTEREST
          ? "Reply shows clear interest and asks for next steps — respond quickly while intent is hot."
          : `Reply classified as ${intentCategory.toLowerCase().replace(/_/g, " ")}.`,
      suggestedReply:
        intentCategory === IntentCategory.POSITIVE_INTEREST
          ? "Hi! Great to hear that — I can send pricing over right now, or we can grab a 15-minute call. Does tomorrow at 10am or 2pm suit you better?"
          : "Thanks for getting back to me! Happy to answer any questions — what would be most useful right now?",
    };
  }
}

function title(input: string): string {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function lower(input: string): string {
  return input.charAt(0).toLowerCase() + input.slice(1);
}
