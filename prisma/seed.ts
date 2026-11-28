/**
 * Seeds the default workspace, a sandbox mailbox, and (in Demo Mode) a
 * realistic sample campaign with prospects at every pipeline stage.
 *
 *   npm run db:seed
 */
import "dotenv/config";
import { MessageDirection, MessageStatus } from "../src/lib/enums";
import { db } from "../src/lib/db";
import { env } from "../src/lib/env";
import { ensureDefaultWorkspace, ensureSandboxMailbox } from "../src/lib/workspace";

const DEMO_BUSINESS = {
  businessName: "Brightbook Booking",
  websiteUrl: "https://brightbook.example.com",
  location: "Austin, TX",
  niche: "dental clinics",
  offerSummary:
    "Brightbook Booking gives dental clinics a done-for-you online booking + missed-call textback service, so no patient enquiry is ever lost.",
  valueProposition:
    "More booked appointments from the patients clinics already attract — live in 7 days, no new software to learn.",
};

const DEMO_LEADS = [
  {
    companyName: "Sunset Valley Dental Studio",
    domain: "sunsetvalleydental.com",
    email: "frontdesk@sunsetvalleydental.com",
    contactName: "Dr. Amelia Hart",
    buyingSignal: "Google listing shows 3.2 stars with recent complaints about missed calls",
    fitScore: 91,
    verificationStatus: "VALID",
    status: "VERIFIED",
  },
  {
    companyName: "Barton Springs Family Dental",
    domain: "bartonspringsdental.com",
    email: "hello@bartonspringsdental.com",
    contactName: "Marcus Reyes",
    buyingSignal: "Announced a second location last month and is hiring two front-desk staff",
    fitScore: 88,
    verificationStatus: "VALID",
    status: "VERIFIED",
  },
  {
    companyName: "Zilker Modern Dentistry",
    domain: "zilkerdentistry.com",
    email: "info@zilkerdentistry.com",
    contactName: null,
    buyingSignal: "Website template last updated years ago; no online booking",
    fitScore: 84,
    verificationStatus: "RISKY",
    status: "QUALIFIED",
  },
  {
    companyName: "Eastgate Orthodontics",
    domain: "eastgateortho.com",
    email: "smile@eastgateortho.com",
    contactName: "Priya Natarajan",
    buyingSignal: "Relies on a Facebook page only — no website found",
    fitScore: 78,
    verificationStatus: "VALID",
    status: "VERIFIED",
  },
  {
    companyName: "Hill Country Pediatric Smiles",
    domain: "hillcountrysmiles.com",
    email: "office@hillcountrysmiles.com",
    contactName: "Dana Whitfield",
    buyingSignal: "Posted a hiring ad for an office manager on a local job board",
    fitScore: 76,
    verificationStatus: "VALID",
    status: "VERIFIED",
  },
  {
    companyName: "Riverside Dental Care",
    domain: "riversidedentalatx.com",
    email: "care@riversidedentalatx.com",
    contactName: "Dr. Sam Okafor",
    buyingSignal: "Owner publicly mentioned phone overload after a staff resignation",
    fitScore: 82,
    verificationStatus: "VALID",
    status: "QUEUED",
  },
  {
    companyName: "Lone Star Implant Studio",
    domain: "lonestarimplants.com",
    email: "book@lonestarimplants.mailinator.com",
    contactName: null,
    buyingSignal: "Extended hours announced; booking is phone-only",
    fitScore: 55,
    verificationStatus: "INVALID",
    status: "QUALIFIED",
  },
  {
    companyName: "Shoal Creek Family Dental",
    domain: "shoalcreekdental.com",
    email: null,
    contactName: "Ellie Tran",
    buyingSignal: "Website SSL certificate recently expired",
    fitScore: 61,
    verificationStatus: "INVALID",
    status: "QUALIFIED",
  },
];

async function seedDemoCampaign(workspaceId: string) {
  const existing = await db.campaign.findFirst({
    where: { workspaceId, businessName: DEMO_BUSINESS.businessName },
  });
  const campaign =
    existing ??
    (await db.campaign.create({
      data: {
        workspaceId,
        businessName: DEMO_BUSINESS.businessName,
        websiteUrl: DEMO_BUSINESS.websiteUrl,
        location: DEMO_BUSINESS.location,
        niche: DEMO_BUSINESS.niche,
        offerSummary: DEMO_BUSINESS.offerSummary,
        valueProposition: DEMO_BUSINESS.valueProposition,
        senderName: "Alex Founder",
        senderCompany: "Brightbook Booking",
        approvalMode: "APPROVAL",
        status: "ACTIVE",
        icp: JSON.stringify({
          industries: ["dental clinics", "small dental teams (1-20 staff)"],
          companySize: "1-20 employees, 1-3 locations",
          geographies: ["Austin, TX"],
          painPoints: [
            "Missed calls become missed appointments",
            "No online booking — patients phone during work hours",
            "Slow replies lose patients to competitors",
          ],
          buyingSignals: [
            "Hiring front-desk staff",
            "Poor reviews mentioning missed calls",
            "No online booking on the website",
            "Recently opened a second location",
          ],
        }),
        searchQueries: JSON.stringify([
          "dental clinic Austin TX hiring office manager",
          "dental clinic Austin TX no online booking",
          "dental clinic Austin TX bad reviews missed calls",
          "dental clinic Austin TX new location opening",
        ]),
      },
    }));

  // Leads
  const leadIds: string[] = [];
  for (const lead of DEMO_LEADS) {
    const created = await db.lead.upsert({
      where: { workspaceId_domain: { workspaceId, domain: lead.domain } },
      update: {},
      create: {
        workspaceId,
        campaignId: campaign.id,
        companyName: lead.companyName,
        domain: lead.domain,
        email: lead.email,
        contactName: lead.contactName,
        buyingSignal: lead.buyingSignal,
        fitScore: lead.fitScore,
        verificationStatus: lead.verificationStatus,
        verificationReason:
          lead.verificationStatus === "VALID"
            ? "Syntax OK, not role/disposable, MX records present, not suppressed"
            : lead.verificationStatus === "INVALID"
              ? lead.email?.includes("mailinator")
                ? "Disposable email domain"
                : "No email address found on the site"
              : "DNS lookup failed — demo mode: allowed through for testing",
        status: lead.status,
        rawContext: JSON.stringify({
          snippet: `${lead.companyName} — family dental practice in Austin, TX. ${lead.buyingSignal}.`,
          scoreReason: "Strong ICP match with an active, concrete buying signal. (seeded demo lead)",
          scraped: { ok: true, title: lead.companyName, description: "Seeded demo prospect", triggerEvidence: [lead.buyingSignal] },
          discoveredAt: new Date().toISOString(),
        }),
      },
    });
    leadIds.push(created.id);
  }

  // One approved+sent sandbox thread (so "Simulate Positive Reply" works instantly)
  const sentCount = await db.outreachMessage.count({
    where: { workspaceId, direction: MessageDirection.OUTBOUND, status: MessageStatus.SENT },
  });
  if (sentCount === 0) {
    const sandbox = await ensureSandboxMailbox(workspaceId);
    if (!sandbox) throw new Error("Demo seeding requires a sandbox mailbox (DEMO_MODE must be true)");
    const target = await db.lead.findFirst({
      where: { workspaceId, domain: "bartonspringsdental.com" },
    });
    if (target) {
      const body = [
        "Hi Marcus,",
        "",
        "I saw Barton Springs Family Dental just announced a second location and is hiring two front-desk staff. Congrats — growth like that usually means more calls than the team can answer.",
        "",
        "That's exactly what Brightbook fixes: every missed call gets an instant text-back, and patients book online in two taps. Clinics like yours typically recover 10-15 extra appointments a month.",
        "",
        "Worth a quick 5-minute chat this week?",
        "",
        "— Alex, Brightbook Booking",
        "",
        'P.S. If you\'d rather not hear from me again, just reply "unsubscribe" and I\'ll remove you immediately.',
      ].join("\n");
      await db.outreachMessage.create({
        data: {
          workspaceId,
          leadId: target.id,
          campaignId: campaign.id,
          mailboxId: sandbox.id,
          direction: MessageDirection.OUTBOUND,
          subject: "Quick idea for Barton Springs Family Dental",
          body,
          status: MessageStatus.SENT,
          aiDraft: true,
          sentAt: new Date(Date.now() - 3600_000),
          headers: JSON.stringify({ messageId: `<seed-demo-${Date.now()}@gdeck.org>`, sandbox: true }),
        },
      });
      await db.lead.update({ where: { id: target.id }, data: { status: "CONTACTED" } });
      await db.mailbox.update({
        where: { id: sandbox.id },
        data: { sentToday: 1, sentTodayDate: new Date(new Date().setHours(0, 0, 0, 0)), sentTotal: 1 },
      });
    }
  }

  console.log(`Seeded demo campaign "${campaign.businessName}" with ${DEMO_LEADS.length} leads.`);
}

async function main() {
  console.log("Seeding gdeck…");
  const ws = await ensureDefaultWorkspace();
  console.log(`Workspace ready: ${ws.name} (${ws.id})`);

  if (env.demoMode) {
    const sandbox = await ensureSandboxMailbox(ws.id);
    if (sandbox) console.log(`Sandbox mailbox ready: ${sandbox.email}`);
    await seedDemoCampaign(ws.id);
  } else {
    console.log("PRODUCTION mode — bootstrapped workspace only, no demo data.");
  }

  console.log("Seed complete ✓");
  await db.$disconnect();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
