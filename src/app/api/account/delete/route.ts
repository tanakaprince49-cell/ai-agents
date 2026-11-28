import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureDefaultWorkspace } from "@/lib/workspace";
import { SESSION_COOKIE } from "@/lib/session";

/**
 * Permanently deletes the workspace and ALL associated data (campaigns,
 * leads, messages, mailboxes, alerts, suppressions, usage logs), clears the
 * session, and removes orphaned owner user records. Irreversible.
 */
export async function POST() {
  try {
    const ws = await ensureDefaultWorkspace();
    const id = ws.id;

    await db.$transaction([
      db.leadReplyAlert.deleteMany({ where: { workspaceId: id } }),
      db.outreachMessage.deleteMany({ where: { workspaceId: id } }),
      db.lead.deleteMany({ where: { workspaceId: id } }),
      db.campaign.deleteMany({ where: { workspaceId: id } }),
      db.mailbox.deleteMany({ where: { workspaceId: id } }),
      db.suppressionEntry.deleteMany({ where: { workspaceId: id } }),
      db.aIUsageLog.deleteMany({ where: { workspaceId: id } }),
      db.workspace.delete({ where: { id } }),
    ]);
    // Drop owner users that no longer own any workspace.
    await db.user.deleteMany({ where: { workspaces: { none: {} } } });

    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, maxAge: 0, path: "/" });
    return res;
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Delete failed" },
      { status: 500 },
    );
  }
}
