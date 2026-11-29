/** Professional, email-client-safe templates (table layout, inline styles).
 *  Every template produces BOTH an HTML part and a clean plain-text part. */

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

/** Shared shell: gdeck header, centered 600px card, footer. */
function layout(opts: {
  pill: string;
  pillColor: string;
  title: string;
  subtitle: string;
  body: string;
  footer: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(opts.subtitle)}</title></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;">${esc(opts.subtitle)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
        <tr>
          <td style="background-color:#0f172a;border-radius:14px 14px 0 0;padding:20px 32px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td style="color:#ffffff;font-size:20px;font-weight:700;letter-spacing:-0.3px;">gdeck</td>
              <td align="right">
                <span style="display:inline-block;background-color:${opts.pillColor};color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;padding:5px 12px;border-radius:999px;">${esc(opts.pill)}</span>
              </td>
            </tr></table>
          </td>
        </tr>
        <tr>
          <td style="background-color:#ffffff;padding:32px;border-left:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">
            <h1 style="margin:0 0 6px;font-size:22px;line-height:1.3;color:#0f172a;font-weight:700;">${esc(opts.title)}</h1>
            <p style="margin:0 0 24px;font-size:14px;color:#64748b;">${esc(opts.subtitle)}</p>
            ${opts.body}
          </td>
        </tr>
        <tr>
          <td style="background-color:#f8fafc;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 14px 14px;padding:18px 32px;">
            <p style="margin:0;font-size:11px;line-height:1.6;color:#94a3b8;">${opts.footer}</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function row(label: string, value: string): string {
  return `<tr>
    <td style="padding:8px 0;font-size:12px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;vertical-align:top;width:130px;">${esc(label)}</td>
    <td style="padding:8px 0;font-size:14px;color:#0f172a;">${value}</td>
  </tr>`;
}

// ── Hot-lead alert ──────────────────────────────────────────────────────────

export type AlertEmailPayload = {
  workspace: string;
  lead: {
    name: string;
    company: string;
    email: string | null;
    fitScore: number;
    buyingSignal: string | null;
  };
  intent: string;
  summary: string;
  suggestedReply: string | null;
  urgencyMinutes: number;
  thread: { direction: string; body: string; at: string }[];
  dashboardUrl: string;
};

export function alertEmailSubject(p: AlertEmailPayload): string {
  return `Hot lead: ${p.lead.company} replied with interest - respond within ${p.urgencyMinutes} min`;
}

export function alertEmailHtml(p: AlertEmailPayload): string {
  const leadRows = [
    row("Company", `<strong>${esc(p.lead.company)}</strong>`),
    row("Contact", esc(p.lead.name)),
    p.lead.email ? row("Email", `<a href="mailto:${esc(p.lead.email)}" style="color:#2563eb;text-decoration:none;">${esc(p.lead.email)}</a>`) : "",
    row("Fit score", `<span style="display:inline-block;background-color:#dcfce7;color:#166534;font-weight:700;font-size:13px;padding:3px 10px;border-radius:999px;">${p.lead.fitScore}/100</span>`),
    p.lead.buyingSignal ? row("Buying signal", esc(p.lead.buyingSignal)) : "",
  ].join("");

  const thread = p.thread.length
    ? `<h3 style="margin:28px 0 10px;font-size:13px;font-weight:700;color:#0f172a;text-transform:uppercase;letter-spacing:0.6px;">Conversation</h3>
       ${p.thread
         .map(
           (t) => `<div style="border-left:3px solid ${t.direction === "INBOUND" ? "#2563eb" : "#cbd5e1"};background-color:#f8fafc;border-radius:0 8px 8px 0;padding:10px 14px;margin:0 0 8px;">
             <p style="margin:0 0 4px;font-size:11px;font-weight:600;color:#64748b;">${t.direction === "INBOUND" ? esc(p.lead.company) : "You"} &middot; ${esc(fmtTime(t.at))}</p>
             <p style="margin:0;font-size:13px;line-height:1.6;color:#334155;white-space:pre-wrap;">${esc(t.body)}</p>
           </div>`,
         )
         .join("")}`
    : "";

  const suggested = p.suggestedReply
    ? `<h3 style="margin:28px 0 10px;font-size:13px;font-weight:700;color:#0f172a;text-transform:uppercase;letter-spacing:0.6px;">Suggested reply</h3>
       <div style="background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:14px 16px;">
         <p style="margin:0;font-size:14px;line-height:1.7;color:#1e3a8a;white-space:pre-wrap;">${esc(p.suggestedReply)}</p>
       </div>`
    : "";

  return layout({
    pill: "Hot lead",
    pillColor: "#dc2626",
    title: `${p.lead.company} replied with interest`,
    subtitle: `Positive reply received - respond within ${p.urgencyMinutes} minutes for the best conversion.`,
    body: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:12px;padding:8px 18px;margin:0 0 4px;">
        ${leadRows}
      </table>
      <h3 style="margin:24px 0 8px;font-size:13px;font-weight:700;color:#0f172a;text-transform:uppercase;letter-spacing:0.6px;">Summary</h3>
      <p style="margin:0;font-size:14px;line-height:1.7;color:#334155;">${esc(p.summary)}</p>
      ${suggested}
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 4px;"><tr>
        <td style="background-color:#2563eb;border-radius:10px;">
          <a href="${esc(p.dashboardUrl)}" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">Open the conversation in gdeck</a>
        </td>
      </tr></table>
      ${thread}`,
    footer: `You're receiving this because instant buyer alerts are enabled for <strong>${esc(p.workspace)}</strong>. Manage your alert channels in gdeck &rarr; Settings.`,
  });
}

export function alertEmailText(p: AlertEmailPayload): string {
  return [
    `${p.lead.company} replied with interest`,
    ``,
    `Contact: ${p.lead.name}${p.lead.email ? ` <${p.lead.email}>` : ""}`,
    `Fit score: ${p.lead.fitScore}/100`,
    p.lead.buyingSignal ? `Buying signal: ${p.lead.buyingSignal}` : "",
    ``,
    `Summary`,
    p.summary,
    ``,
    p.suggestedReply ? `Suggested reply\n${p.suggestedReply}\n` : "",
    `Open the conversation: ${p.dashboardUrl}`,
    ``,
    p.thread.length
      ? `Conversation\n` +
        p.thread
          .map((t) => `[${t.direction === "INBOUND" ? p.lead.company : "You"} - ${fmtTime(t.at)}]\n${t.body}`)
          .join("\n\n")
      : "",
    ``,
    `You received this because instant buyer alerts are enabled for ${p.workspace}. Manage alert channels in gdeck Settings.`,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

// ── Mailbox connection test ─────────────────────────────────────────────────

export function mailboxTestEmailHtml(email: string, provider: string): string {
  return layout({
    pill: "Connected",
    pillColor: "#16a34a",
    title: "Your mailbox is connected and sending",
    subtitle: `This test confirms gdeck can send email through ${email}.`,
    body: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:12px;padding:8px 18px;">
        ${row("Mailbox", `<strong>${esc(email)}</strong>`)}
        ${row("Provider", esc(provider === "GMAIL_API" ? "Gmail (Google OAuth)" : "SMTP"))}
        ${row("Verified at", esc(fmtTime(new Date().toISOString())))}
      </table>
      <p style="margin:24px 0 0;font-size:14px;line-height:1.7;color:#334155;">
        Everything is working. Outreach you approve in gdeck will be sent from this mailbox,
        and replies to those emails will be picked up automatically.
      </p>`,
    footer: `This is a one-off test message you requested from gdeck &rarr; Settings. No action is needed.`,
  });
}

export function mailboxTestEmailText(email: string, provider: string): string {
  return [
    `Your mailbox is connected and sending`,
    ``,
    `This test confirms gdeck can send email through ${email}.`,
    `Provider: ${provider === "GMAIL_API" ? "Gmail (Google OAuth)" : "SMTP"}`,
    `Verified at: ${fmtTime(new Date().toISOString())}`,
    ``,
    `Outreach you approve in gdeck will be sent from this mailbox, and replies will be picked up automatically.`,
    ``,
    `This is a one-off test message you requested from gdeck Settings. No action is needed.`,
  ].join("\n");
}
