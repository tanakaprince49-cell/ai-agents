import { IntentCategory } from "@/lib/enums";

export type AiTask =
  | "extract_icp"
  | "score_prospects"
  | "draft_emails"
  | "classify_reply";

export type GenerateJSONRequest<T = unknown> = {
  task: AiTask;
  system: string;
  prompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  /** Owning workspace — used for usage logging and the per-workspace daily
   *  fair-share cap. Omit only for truly global/system work. */
  workspaceId?: string | null;
  _type?: T;
};

export type GenerateJSONResult<T> = {
  data: T;
  model: string;
  tokensUsed: number;
};

export interface AIProvider {
  readonly name: string;
  generateJSON<T>(req: GenerateJSONRequest): Promise<GenerateJSONResult<T>>;
}

// ── High-level operation types ────────────────────────────────────────────────

export type IcpExtraction = {
  offerSummary: string;
  valueProposition: string;
  icp: {
    industries: string[];
    companySize: string;
    geographies: string[];
    painPoints: string[];
    buyingSignals: string[];
  };
  searchQueries: string[];
};

export type ProspectScoreInput = {
  id: string;
  companyName: string;
  domain: string;
  snippet: string;
  signalEvidence?: string;
  email?: string | null;
};

export type ScoreOutput = {
  id: string;
  fitScore: number;
  qualified: boolean;
  buyingSignal: string;
  reason: string;
};

export type DraftLeadInput = {
  id: string;
  companyName: string;
  contactName?: string | null;
  domain?: string | null;
  buyingSignal?: string | null;
  location?: string | null;
};

export type DraftOutput = {
  id: string;
  subject: string;
  body: string;
};

export type ReplyClassification = {
  intentCategory: IntentCategory;
  summary: string;
  suggestedReply: string;
};

export const INTENT_CATEGORIES: IntentCategory[] = [
  IntentCategory.POSITIVE_INTEREST,
  IntentCategory.OBJECTION_OR_QUESTION,
  IntentCategory.TIMING_LATER,
  IntentCategory.UNSUBSCRIBE_OPT_OUT,
  IntentCategory.BOUNCE_OR_OOO,
];

export const OPT_OUT_LINE =
  'P.S. If you would rather not hear from me again just reply "unsubscribe" and I will remove you immediately.';
