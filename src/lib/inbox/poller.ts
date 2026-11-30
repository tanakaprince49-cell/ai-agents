import { transportForMailbox } from "@/lib/mail";
import { isInvalidGrantError } from "@/lib/mail/gmail-transport";
import { db } from "@/lib/db";
import { ingestInboundReply } from "@/lib/pipeline/replies";

export type PollResult = {
  mailboxesPolled: number;
  repliesFound: number;
  matched: number;
  errors: string[];
};

/** Poll every real inbox connected to the workspace and ingest matched replies. */
export async function pollWorkspaceInbox(workspaceId: string): Promise<PollResult> {
  const result: PollResult = { mailboxesPolled: 0, repliesFound: 0, matched: 0, errors: [] };

  const mailboxes = await db.mailbox.findMany({
    where: { workspaceId, status: "ACTIVE" },
  });

  for (const mailbox of mailboxes) {
    const since = mailbox.lastPollAt ?? new Date(Date.now() - 3 * 86_400_000);
    try {
      const transport = transportForMailbox(mailbox);
      const replies = await transport.pollReplies(
        { id: mailbox.id, email: mailbox.email, config: mailbox.config },
        since,
      );
      result.mailboxesPolled++;
      result.repliesFound += replies.length;

      for (const reply of replies) {
        const ingested = await ingestInboundReply(workspaceId, mailbox.id, reply);
        if (ingested) result.matched++;
      }

      await db.mailbox.update({ where: { id: mailbox.id }, data: { lastPollAt: new Date() } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isInvalidGrantError(msg)) {
        // Dead refresh token (Testing-mode tokens expire after 7 days).
        // Flip the mailbox out of ACTIVE so polls, sends, and alerts stop
        // hammering Google with a token that can never work again — the
        // Settings UI flags it for a one-click reconnect.
        await db.mailbox.update({ where: { id: mailbox.id }, data: { status: "ERROR" } });
        result.errors.push(
          `${mailbox.email}: invalid_grant — Gmail connection expired (Google refreshes test-mode connections every 7 days). Reconnect the mailbox in Settings to resume.`,
        );
      } else {
        result.errors.push(`${mailbox.email}: ${msg}`);
      }
    }
  }
  return result;
}
