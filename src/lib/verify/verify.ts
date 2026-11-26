import { promises as dns } from "node:dns";
import { VerificationStatus } from "@/lib/enums";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

const EMAIL_SYNTAX_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9._%+-]*[a-zA-Z0-9])?@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)+$/;

const ROLE_PREFIXES = [
  "info@", "support@", "sales@", "contact@", "admin@", "webmaster@",
  "noreply@", "no-reply@", "donotreply@", "privacy@", "abuse@",
];

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com",
  "temp-mail.org", "yopmail.com", "throwawaymail.com", "getnada.com",
  "trashmail.com", "sharklasers.com", "dispostable.com", "maildrop.cc",
]);

export type VerificationResult = {
  email: string | null;
  status: VerificationStatus;
  reason: string;
};

export async function verifyEmail(input: {
  email: string | null | undefined;
  workspaceId: string;
}): Promise<VerificationResult> {
  const email = (input.email ?? "").trim().toLowerCase() || null;

  // 1. Syntax
  if (!email) return { email: null, status: VerificationStatus.INVALID, reason: "No email address found on the site" };
  if (!EMAIL_SYNTAX_RE.test(email)) {
    return { email, status: VerificationStatus.INVALID, reason: "Email address fails syntax validation" };
  }

  // 2. Role / disposable filtering
  if (ROLE_PREFIXES.some((p) => email.startsWith(p))) {
    return { email, status: VerificationStatus.RISKY, reason: `Role-based address (${email.split("@")[0]}@) — lower engagement, higher spam-report risk` };
  }
  const domain = email.split("@")[1];
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { email, status: VerificationStatus.INVALID, reason: "Disposable email domain" };
  }

  // 3. Global suppression list
  const suppressed = await db.suppressionEntry.findFirst({
    where: { OR: [{ email }, { domain }] },
  });
  if (suppressed) {
    return { email, status: VerificationStatus.SUPPRESSED, reason: `On global suppression list (${suppressed.reason})` };
  }

  // 4. DNS MX lookup — does the domain accept mail at all?
  try {
    const mx = await withTimeout(dns.resolveMx(domain), 6_000);
    if (!mx || mx.length === 0) {
      return failOrRisky(email, `Domain ${domain} has no MX records — cannot receive email`);
    }
  } catch {
    return failOrRisky(email, `DNS lookup failed for ${domain} — domain may not exist or accepts no mail`);
  }

  return { email, status: VerificationStatus.VALID, reason: "Syntax OK, not role/disposable, MX records present, not suppressed" };
}

/** In demo mode an unverifiable domain is marked RISKY (not invalid) so the
 *  full pipeline stays clickable end-to-end with sample domains. */
function failOrRisky(email: string, reason: string): VerificationResult {
  if (env.demoMode) return { email, status: VerificationStatus.RISKY, reason: `${reason} (demo mode: allowed through for testing)` };
  return { email, status: VerificationStatus.INVALID, reason };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) => setTimeout(() => reject(new Error("DNS timeout")), ms)),
  ]);
}

/** Run the verification gate over a set of lead ids and persist results. */
export async function runVerificationForLeads(workspaceId: string, leadIds: string[]) {
  const leads = await db.lead.findMany({
    where: { id: { in: leadIds }, workspaceId },
    select: { id: true, email: true },
  });

  const results = await Promise.all(
    leads.map(async (lead) => {
      const verdict = await verifyEmail({ email: lead.email, workspaceId });
      await db.lead.update({
        where: { id: lead.id },
        data: {
          email: verdict.email,
          verificationStatus: verdict.status,
          verificationReason: verdict.reason,
          status: verdict.status === "VALID" ? "VERIFIED" : verdict.status === "SUPPRESSED" ? "SUPPRESSED" : "QUALIFIED",
        },
      });
      return { leadId: lead.id, status: verdict.status };
    }),
  );

  return {
    verified: results.filter((r) => r.status === "VALID").length,
    risky: results.filter((r) => r.status === "RISKY").length,
    invalid: results.filter((r) => r.status === "INVALID").length,
    suppressed: results.filter((r) => r.status === "SUPPRESSED").length,
  };
}
