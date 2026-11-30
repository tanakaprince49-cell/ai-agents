export type LeadCandidate = {
  companyName: string;
  domain: string;
  sourceUrl: string;
  snippet: string;
  signalEvidence?: string;
  email?: string | null;
};

export type SearchRequest = {
  queries: string[];
  location: string;
  niche: string;
  limit: number;
};

export type SearchResponse = {
  candidates: LeadCandidate[];
  /** Results thrown away because the domain is a job board/directory. */
  blockedAggregators: number;
  /** Raw organic results received across all queries. */
  rawResults: number;
  /** Per-query visibility: what was searched and how many raw results came back. */
  queryStats: { query: string; raw: number; error?: string }[];
};

export interface LeadSearchProvider {
  readonly name: string;
  search(req: SearchRequest): Promise<SearchResponse>;
}
