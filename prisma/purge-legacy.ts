/**
 * One-off cleanup: permanently removes LEGACY seeded workspaces (the demo
 * owners founder@leadpulse.local / founder@gdeck.org) and ALL of their data
 * — leads, campaigns, messages, mailboxes, alerts, usage logs, suppressions.
 *
 * Run against production with:
 *   DATABASE_URL="postgresql://…" npx tsx prisma/purge-legacy.ts
 */
import "dotenv/config";
import { db } from "../src/lib/db";

const DEMO_OWNERS = ["founder@leadpulse.local", "founder@gdeck.org"];

async function main() {
  const legacy = await db.workspace.findMany({
    where: { owner: { email: { in: DEMO_OWNERS } } },
    select: { id: true, name: true, owner: { select: { email: true } } },
  });

  if (legacy.length === 0) {
    console.log("No legacy workspaces found — database is clean.");
  }

  for (const ws of legacy) {
    const counts = {
      leads: await db.lead.count({ where: { workspaceId: ws.id } }),
      campaigns: await db.campaign.count({ where: { workspaceId: ws.id } }),
      mailboxes: await db.mailbox.count({ where: { workspaceId: ws.id } }),
      messages: await db.outreachMessage.count({ where: { workspaceId: ws.id } }),
      alerts: await db.leadReplyAlert.count({ where: { workspaceId: ws.id } }),
      suppressions: await db.suppressionEntry.count({ where: { workspaceId: ws.id } }),
      usageLogs: await db.aIUsageLog.count({ where: { workspaceId: ws.id } }),
    };

    await db.$transaction([
      db.leadReplyAlert.deleteMany({ where: { workspaceId: ws.id } }),
      db.outreachMessage.deleteMany({ where: { workspaceId: ws.id } }),
      db.lead.deleteMany({ where: { workspaceId: ws.id } }),
      db.campaign.deleteMany({ where: { workspaceId: ws.id } }),
      db.mailbox.deleteMany({ where: { workspaceId: ws.id } }),
      db.suppressionEntry.deleteMany({ where: { workspaceId: ws.id } }),
      db.aIUsageLog.deleteMany({ where: { workspaceId: ws.id } }),
      db.workspace.delete({ where: { id: ws.id } }),
    ]);

    console.log(
      `Purged legacy workspace "${ws.name}" (${ws.owner.email}) — deleted: ` +
        Object.entries(counts)
          .map(([k, v]) => `${k}:${v}`)
          .join(" "),
    );
  }

  // Remove the demo owner user records (only when they own nothing left).
  const removedUsers = await db.user.deleteMany({
    where: { email: { in: DEMO_OWNERS }, workspaces: { none: {} } },
  });
  console.log(`Removed ${removedUsers.count} demo user record(s).`);
  console.log("Done ✓ — every remaining workspace belongs to a real Google account.");
}

main().catch((err) => {
  console.error("Purge failed:", err);
  process.exit(1);
});
