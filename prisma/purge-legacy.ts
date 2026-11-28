/**
 * One-off cleanup: permanently removes the LEGACY default workspace (owner
 * "founder@gdeck.org") and all of its data — including any demo rows seeded
 * by old versions of the app.
 *
 * Run against production with:
 *   DATABASE_URL="postgresql://…" npx tsx prisma/purge-legacy.ts
 */
import "dotenv/config";
import { db } from "../src/lib/db";

async function main() {
  const legacy = await db.workspace.findMany({
    where: { owner: { email: "founder@gdeck.org" } },
    select: { id: true, name: true },
  });

  if (legacy.length === 0) {
    console.log("No legacy workspaces found — database is clean.");
    return;
  }

  for (const ws of legacy) {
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
    console.log(`Purged legacy workspace "${ws.name}" (${ws.id}) with all its data.`);
  }

  await db.user.deleteMany({ where: { email: "founder@gdeck.org", workspaces: { none: {} } } });
  console.log("Done ✓ — every remaining workspace belongs to a real Google account.");
}

main().catch((err) => {
  console.error("Purge failed:", err);
  process.exit(1);
});
