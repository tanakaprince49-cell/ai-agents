import { apiError, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { transportForMailbox, withMailboxConfig } from "@/lib/mail";
import { generateMessageId } from "@/lib/mail/mime";
import { ensureDefaultWorkspace } from "@/lib/workspace";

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
        if (mailbox.provider === "SANDBOX") {
          // send a sandbox probe message so it appears in the UI
          await transport.send(
            withMailboxConfig(
              {
                from: mailbox.email,
                to: "preview@leadpulse.local",
                subject: "[Sandbox] Test send from LeadPulse AI",
                text: "This sandbox email was never really sent — it only exists in the UI preview.",
                messageId: generateMessageId("test"),
                config: undefined,
              },
              mailbox,
            ),
          );
          return ok({ test: { ok: true, message: "Sandbox probe written to the UI preview (nothing was sent)" } });
        }
        if (transport.verify) {
          const result = await transport.verify();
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
