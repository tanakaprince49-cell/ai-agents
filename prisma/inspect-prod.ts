import "dotenv/config";
import { db } from "../src/lib/db";

async function main() {
  const workspaces = await db.workspace.findMany({
    include: { owner: { select: { email: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });

  console.log(`\n=== ${workspaces.length} workspace(s) ===`);
  for (const ws of workspaces) {
    const [leads, campaigns, mailboxes, messages, alerts, usage, suppressions] =
      await Promise.all([
        db.lead.count({ where: { workspaceId: ws.id } }),
        db.campaign.count({ where: { workspaceId: ws.id } }),
        db.mailbox.count({ where: { workspaceId: ws.id } }),
        db.outreachMessage.count({ where: { workspaceId: ws.id } }),
        db.leadReplyAlert.count({ where: { workspaceId: ws.id } }),
        db.aIUsageLog.count({ where: { workspaceId: ws.id } }),
        db.suppressionEntry.count({ where: { workspaceId: ws.id } }),
      ]);
    console.log(
      `- "${ws.name}" owner=${ws.owner.email} created=${ws.createdAt.toISOString().slice(0, 10)}\n` +
        `    leads=${leads} campaigns=${campaigns} mailboxes=${mailboxes} messages=${messages} alerts=${alerts} usageLogs=${usage} suppressions=${suppressions}`,
    );
  }

  const users = await db.user.findMany({ select: { email: true, createdAt: true } });
  console.log(`\n=== ${users.length} user(s) ===`);
  for (const u of users) console.log(`- ${u.email} (since ${u.createdAt.toISOString().slice(0, 10)})`);

  const demoLeads = await db.lead.count({
    where: {
      OR: [
        { domain: { contains: "example.com" } },
        { email: { contains: "example.com" } },
        { companyName: { contains: "Demo" } },
      ],
    },
  });
  console.log(`\nDemo-pattern leads (example.com / "Demo") across ALL workspaces: ${demoLeads}`);
}

main().catch((e) => {
  console.error("inspect failed:", e);
  process.exit(1);
});
