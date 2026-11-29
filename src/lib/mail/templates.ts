/** Professional, email-client-safe templates (table layout, inline styles)
 *  styled to match the gdeck app UI: #f6f9fe canvas, white cards with blue
 *  borders, blue-gradient CTAs, and the gdeck logo.
 *  Every template produces BOTH an HTML part and a clean plain-text part. */

const LOGO_URL = "https://gdeck.org/images/gdeck-logo.png";
/** Animated wind background (the login screen's CoolBlueWindBackdrop rendered
 *  as a looping full-page GIF — email clients strip CSS animations, so a GIF
 *  background is the reliable way to animate email; Outlook falls back to the
 *  solid #f6f9fe canvas). Edges fade into the canvas color so cover-cropping
 *  never shows seams. The white card floats on top, so text stays readable. */
const WIND_URL = "https://gdeck.org/images/email-wind.gif";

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

/** Shared shell: logo header, white card on the app's light-blue canvas. */
function layout(opts: {
  pill: string;
  pillBg: string;
  pillColor: string;
  title: string;
  subtitle: string;
  body: string;
  footer: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(opts.subtitle)}</title></head>
<body style="margin:0;padding:0;background-color:#f6f9fe;font-family:'DM Sans',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;">${esc(opts.subtitle)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f6f9fe" background="${WIND_URL}" style="background-color:#f6f9fe;background-image:url('${WIND_URL}');background-repeat:no-repeat;background-position:center top;background-size:cover;">
    <tr><td align="center" style="padding:36px 16px 8px;">

      <!-- Brand header -->
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:20px;"><tr>
        <td><img src="${LOGO_URL}" alt="gdeck" width="36" height="36" style="display:block;border-radius:9px;" /></td>
        <td style="padding-left:10px;font-size:21px;font-weight:800;color:#0f172a;letter-spacing:-0.4px;font-family:'Plus Jakarta Sans','DM Sans',-apple-system,'Segoe UI',sans-serif;">gdeck</td>
      </tr></table>

      <!-- Card -->
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:600px;width:100%;background-color:rgba(255,255,255,0.45);border:1px solid rgba(219,234,254,0.85);border-radius:16px;box-shadow:0 12px 32px rgba(37,99,235,0.10);">
        <tr>
          <td height="5" bgcolor="#2563eb" style="height:5px;border-radius:16px 16px 0 0;background:linear-gradient(90deg,#1d4ed8 0%,#2563eb 55%,#38bdf8 100%);font-size:0;line-height:0;">&nbsp;</td>
        </tr>
        <tr>
          <td style="padding:34px 36px 30px;">
            <span style="display:inline-block;background-color:${opts.pillBg};color:${opts.pillColor};font-size:11px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;padding:5px 13px;border-radius:999px;margin-bottom:16px;">${esc(opts.pill)}</span>
            <h1 style="margin:0 0 8px;font-size:23px;line-height:1.3;color:#0f172a;font-weight:800;letter-spacing:-0.3px;font-family:'Plus Jakarta Sans','DM Sans',-apple-system,'Segoe UI',sans-serif;">${esc(opts.title)}</h1>
            <p style="margin:0 0 26px;font-size:14px;line-height:1.6;color:#64748b;">${esc(opts.subtitle)}</p>
            ${opts.body}
          </td>
        </tr>
      </table>

      <!-- Footer -->
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;"><tr>
        <td align="center" style="padding:22px 32px 36px;">
          <p style="margin:0;font-size:11px;line-height:1.7;color:#94a3b8;">${opts.footer}</p>
        </td>
      </tr></table>

    </td></tr>
  </table>
</body>
</html>`;
}

function row(label: string, value: string): string {
  return `<tr>
    <td style="padding:9px 0;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.7px;vertical-align:top;width:128px;">${esc(label)}</td>
    <td style="padding:9px 0;font-size:14px;color:#0f172a;">${value}</td>
  </tr>`;
}

function primaryButton(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 0;"><tr>
    <td bgcolor="#2563eb" style="border-radius:12px;background:linear-gradient(180deg,#2563eb 0%,#1d4ed8 100%);box-shadow:0 6px 16px rgba(37,99,235,0.25);">
      <a href="${esc(href)}" style="display:inline-block;padding:13px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">${esc(label)}</a>
    </td>
  </tr></table>`;
}

function secondaryButton(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:12px 0 0;"><tr>
    <td style="border-radius:12px;border:1.5px solid #bfdbfe;background-color:#eff6ff;">
      <a href="${esc(href)}" style="display:inline-block;padding:11px 26px;font-size:13px;font-weight:700;color:#1d4ed8;text-decoration:none;">${esc(label)}</a>
    </td>
  </tr></table>`;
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
  meetingLink?: string | null;
  urgencyMinutes: number;
  thread: { direction: string; body: string; at: string }[];
  dashboardUrl: string;
};

export function alertEmailSubject(p: AlertEmailPayload): string {
  if (p.intent === "POSITIVE_INTEREST") {
    return `Hot lead: ${p.lead.company} replied with interest - respond within ${p.urgencyMinutes} min`;
  }
  if (p.intent === "OBJECTION_OR_QUESTION") return `${p.lead.company} replied with a question`;
  if (p.intent === "TIMING_LATER") return `${p.lead.company} replied - not right now`;
  return `New reply from ${p.lead.company}`;
}

export function alertEmailHtml(p: AlertEmailPayload): string {
  const leadRows = [
    row("Company", `<strong>${esc(p.lead.company)}</strong>`),
    row("Contact", esc(p.lead.name)),
    p.lead.email ? row("Email", `<a href="mailto:${esc(p.lead.email)}" style="color:#2563eb;text-decoration:none;">${esc(p.lead.email)}</a>`) : "",
    row("Fit score", `<span style="display:inline-block;background-color:#dcfce7;color:#166534;font-weight:700;font-size:13px;padding:3px 11px;border-radius:999px;">${p.lead.fitScore}/100</span>`),
    p.lead.buyingSignal ? row("Buying signal", esc(p.lead.buyingSignal)) : "",
  ].join("");

  const isMeet = (p.meetingLink ?? "").includes("meet.google.com");
  const meeting = p.meetingLink
    ? `<h3 style="margin:28px 0 10px;font-size:12px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:0.8px;">Book the call</h3>
       <div bgcolor="#eff6ff" style="background-color:rgba(239,246,255,0.5);border:1px solid rgba(191,219,254,0.85);border-radius:12px;padding:14px 16px;">
         <p style="margin:0 0 4px;font-size:13px;line-height:1.6;color:#1e3a8a;">
           ${isMeet ? "A Google Meet room is ready for this call:" : "Your scheduling link is ready to share:"}
         </p>
         <a href="${esc(p.meetingLink)}" style="font-size:14px;font-weight:700;color:#1d4ed8;word-break:break-all;">${esc(p.meetingLink)}</a>
       </div>`
    : "";

  const thread = p.thread.length
    ? `<h3 style="margin:30px 0 12px;font-size:12px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:0.8px;">Conversation</h3>
       ${p.thread
         .map(
           (t) => `<div bgcolor="${t.direction === "INBOUND" ? "#eff6ff" : "#f8fafc"}" style="border-left:3px solid ${t.direction === "INBOUND" ? "#2563eb" : "#c7d9f8"};background-color:${t.direction === "INBOUND" ? "rgba(239,246,255,0.5)" : "rgba(248,250,252,0.38)"};border-radius:0 10px 10px 0;padding:11px 15px;margin:0 0 8px;">
             <p style="margin:0 0 4px;font-size:11px;font-weight:700;color:#64748b;">${t.direction === "INBOUND" ? esc(p.lead.company) : "You"} &middot; ${esc(fmtTime(t.at))}</p>
             <p style="margin:0;font-size:13px;line-height:1.65;color:#334155;white-space:pre-wrap;">${esc(t.body)}</p>
           </div>`,
         )
         .join("")}`
    : "";

  const suggested = p.suggestedReply
    ? `<h3 style="margin:28px 0 10px;font-size:12px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:0.8px;">Suggested reply</h3>
       <div bgcolor="#f8fafc" style="background-color:rgba(248,250,252,0.42);border:1px solid rgba(226,232,240,0.8);border-radius:12px;padding:14px 16px;">
         <p style="margin:0;font-size:14px;line-height:1.7;color:#1e293b;white-space:pre-wrap;">${esc(p.suggestedReply)}</p>
       </div>`
    : "";

  const isHot = p.intent === "POSITIVE_INTEREST";
  const isQuestion = p.intent === "OBJECTION_OR_QUESTION";
  const isLater = p.intent === "TIMING_LATER";
  return layout({
    pill: isHot ? "Hot lead" : isQuestion ? "Question" : isLater ? "Later" : "Reply received",
    pillBg: isHot ? "#fee2e2" : isQuestion ? "#fef3c7" : isLater ? "#e0f2fe" : "#e0e7ff",
    pillColor: isHot ? "#b91c1c" : isQuestion ? "#b45309" : isLater ? "#0369a1" : "#3730a3",
    title: isHot
      ? `${p.lead.company} replied with interest`
      : isQuestion
        ? `${p.lead.company} asked a question`
        : isLater
          ? `${p.lead.company} replied — not right now`
          : `${p.lead.company} replied`,
    subtitle: isHot
      ? `A prospect just showed buying intent. Responding within ${p.urgencyMinutes} minutes gives you the best chance of converting.`
      : isQuestion
        ? "They engaged with your outreach and raised something. A fast, helpful answer keeps the deal warm."
        : isLater
          ? "The timing is not right for them yet. The suggested reply keeps the door open."
          : "A prospect replied to your outreach. See the conversation and the suggested next step in gdeck.",
    body: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f8fbff" style="border:1px solid rgba(219,234,254,0.9);border-radius:12px;padding:10px 20px;background-color:rgba(248,251,255,0.5);">
        ${leadRows}
      </table>
      <h3 style="margin:26px 0 8px;font-size:12px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:0.8px;">Summary</h3>
      <p style="margin:0;font-size:14px;line-height:1.7;color:#334155;">${esc(p.summary)}</p>
      ${suggested}
      ${meeting}
      ${primaryButton(p.dashboardUrl, "Open the conversation in gdeck")}
      ${thread}`,
    footer: `You're receiving this because instant buyer alerts are enabled for <strong>${esc(p.workspace)}</strong>.<br/>Manage your alert channels in gdeck &rarr; Settings.`,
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
    p.meetingLink ? `Book the call: ${p.meetingLink}\n` : "",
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
    pillBg: "#dcfce7",
    pillColor: "#15803d",
    title: "Your mailbox is connected and sending",
    subtitle: `This test confirms gdeck can send email through ${email}.`,
    body: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f8fbff" style="border:1px solid rgba(219,234,254,0.9);border-radius:12px;padding:10px 20px;background-color:rgba(248,251,255,0.5);">
        ${row("Mailbox", `<strong>${esc(email)}</strong>`)}
        ${row("Provider", esc(provider === "GMAIL_API" ? "Gmail (Google OAuth)" : "SMTP"))}
        ${row("Verified at", esc(fmtTime(new Date().toISOString())))}
      </table>
      <p style="margin:24px 0 0;font-size:14px;line-height:1.7;color:#334155;">
        Everything is working. Outreach you approve in gdeck will be sent from this mailbox,
        replies are watched automatically, and hot leads trigger instant alerts.
      </p>`,
    footer: `This is a one-off test message you requested from gdeck &rarr; Settings.<br/>No action is needed.`,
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
    `Outreach you approve in gdeck will be sent from this mailbox, replies are watched automatically, and hot leads trigger instant alerts.`,
    ``,
    `This is a one-off test message you requested from gdeck Settings. No action is needed.`,
  ].join("\n");
}
