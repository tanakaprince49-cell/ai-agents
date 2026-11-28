import { apiError, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { decryptMailboxConfig, transportForMailbox } from "@/lib/mail";
import { ensureDefaultWorkspace } from "@/lib/workspace";

/** Long-running pipeline route — allow up to 30s on Vercel. */
export const maxDuration = 30;

type Body = { action?: "test" | "pause" | "resume" | "delete" };

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const ws = await ensureDefaultWorkspace();
    const body = await readJson<Body>(req);
    const mailbox = await db.mailbox.findFirst({ where: { id: params.id, workspaceId: ws.id } });
    if (!mailbox) throw new Error("Mailbox not found");

    switch (body.action) {
      case "test": {
        const transport = transportForMailbox(mailbox);
        if (transport.verify) {
          // Pass the mailbox's own stored credentials — verify() with no
          // config falls back to GMAIL_*/SMTP_* env vars, which are not set
          // when the mailbox was connected via OAuth.
          const result = await transport.verify(decryptMailboxConfig(mailbox.config));
          return ok({ test: result });
        }
        return ok({ test: { ok: true, message: "No verifier for this provider" } });
      }
      case "pause":
        await db.mailbox.update({ where: { id: mailbox.id }, data: { status: "PAUSED" } });
        return ok({ message: "Mailbox paused" });
      case "resume":
        await db.mailbox.update({ where: { id: mailbox.id }, data: { status: "ACTIVE" } });
        return ok({ message: "Mailbox resumed" });
      case "delete":
        await db.mailbox.delete({ where: { id: mailbox.id } });
        return ok({ message: "Mailbox deleted" });
      default:
        throw new Error("Unknown action");
    }
  } catch (err) {
    return apiError(err);
  }
}
