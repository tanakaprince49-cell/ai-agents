/**
 * Shared enum constants.
 * The Prisma SQLite connector does not support native enums, so these are
 * enforced at the application layer (schema fields are plain strings).
 */
export const PlanTier = {
  FREE_TRIAL: "FREE_TRIAL",
  STARTER_29: "STARTER_29",
} as const;
export type PlanTier = (typeof PlanTier)[keyof typeof PlanTier];

export const ApprovalMode = {
  APPROVAL: "APPROVAL",
  AUTOPILOT: "AUTOPILOT",
} as const;
export type ApprovalMode = (typeof ApprovalMode)[keyof typeof ApprovalMode];

export const CampaignStatus = {
  DRAFT: "DRAFT",
  ACTIVE: "ACTIVE",
  PAUSED: "PAUSED",
  COMPLETED: "COMPLETED",
} as const;
export type CampaignStatus = (typeof CampaignStatus)[keyof typeof CampaignStatus];

export const LeadStatus = {
  DISCOVERED: "DISCOVERED",
  QUALIFIED: "QUALIFIED",
  VERIFIED: "VERIFIED",
  QUEUED: "QUEUED",
  CONTACTED: "CONTACTED",
  REPLIED: "REPLIED",
  HOT: "HOT",
  SUPPRESSED: "SUPPRESSED",
  DISCARDED: "DISCARDED",
} as const;
export type LeadStatus = (typeof LeadStatus)[keyof typeof LeadStatus];

export const VerificationStatus = {
  PENDING: "PENDING",
  VALID: "VALID",
  RISKY: "RISKY",
  INVALID: "INVALID",
  SUPPRESSED: "SUPPRESSED",
} as const;
export type VerificationStatus = (typeof VerificationStatus)[keyof typeof VerificationStatus];

export const MailboxProvider = {
  GMAIL_API: "GMAIL_API",
  SMTP: "SMTP",
  SANDBOX: "SANDBOX",
} as const;
export type MailboxProvider = (typeof MailboxProvider)[keyof typeof MailboxProvider];

export const MailboxStatus = {
  ACTIVE: "ACTIVE",
  PAUSED: "PAUSED",
} as const;
export type MailboxStatus = (typeof MailboxStatus)[keyof typeof MailboxStatus];

export const MessageDirection = {
  OUTBOUND: "OUTBOUND",
  INBOUND: "INBOUND",
} as const;
export type MessageDirection = (typeof MessageDirection)[keyof typeof MessageDirection];

export const MessageStatus = {
  DRAFT: "DRAFT",
  PENDING_APPROVAL: "PENDING_APPROVAL",
  QUEUED: "QUEUED",
  SENT: "SENT",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
} as const;
export type MessageStatus = (typeof MessageStatus)[keyof typeof MessageStatus];

export const IntentCategory = {
  POSITIVE_INTEREST: "POSITIVE_INTEREST",
  OBJECTION_OR_QUESTION: "OBJECTION_OR_QUESTION",
  TIMING_LATER: "TIMING_LATER",
  UNSUBSCRIBE_OPT_OUT: "UNSUBSCRIBE_OPT_OUT",
  BOUNCE_OR_OOO: "BOUNCE_OR_OOO",
  UNKNOWN: "UNKNOWN",
} as const;
export type IntentCategory = (typeof IntentCategory)[keyof typeof IntentCategory];
