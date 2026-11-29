/** Minimal RFC-822 builder for the Gmail API `raw` send path. */

/** Generate our own RFC-5322 Message-ID so replies can be threaded back.
 *  Uses the sending mailbox's domain (falls back to gdeck.org). */
export function generateMessageId(namespace: string, domain?: string): string {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `<lp-${namespace}-${id}@${domain || "gdeck.org"}>`;
}

/** RFC-2047 encoded-word for non-ASCII header values (e.g. emoji in
 *  subjects) — without this, mail clients render mojibake like "ðŸ"¥". */
function encodeHeader(value: string): string {
  // eslint-disable-next-line no-control-regex
  return /[^\x20-\x7E]/.test(value)
    ? `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`
    : value;
}

export function buildMime(opts: {
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  messageId: string;
  inReplyTo?: string;
  references?: string;
}): string {
  const boundary = `----gdeck-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const headers = [
    `From: ${encodeHeader(opts.from)}`,
    `To: ${opts.to}`,
    `Subject: ${encodeHeader(opts.subject)}`,
    `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: ${opts.messageId}`,
    opts.inReplyTo ? `In-Reply-To: ${opts.inReplyTo}` : null,
    opts.references ? `References: ${opts.references}` : null,
    "MIME-Version: 1.0",
    `X-Mailer: gdeck`,
  ].filter(Boolean);

  if (opts.html) {
    headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    const body = [
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: 8bit",
      "",
      opts.text,
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      "Content-Transfer-Encoding: 8bit",
      "",
      opts.html,
      `--${boundary}--`,
    ].join("\r\n");
    return `${headers.join("\r\n")}\r\n\r\n${body}`;
  }

  headers.push('Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: 8bit");
  return `${headers.join("\r\n")}\r\n\r\n${opts.text}`;
}

export function toBase64Url(input: string): string {
  return Buffer.from(input, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function fromBase64Url(input: string): string {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(b64, "base64").toString("utf8");
}

export function parseEmailAddress(header: string): { email: string; name: string } {
  const match = header.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
  if (match) {
    return {
      name: match[1].trim().replace(/^"|"$/g, ""),
      email: match[2].trim().toLowerCase(),
    };
  }
  return { name: header.split("@")[0] ?? "", email: header.trim().toLowerCase() };
}

/** Very small header-block parser for raw IMAP sources. */
export function parseRawMessage(raw: string): {
  headers: Record<string, string>;
  text: string;
} {
  const separator = raw.indexOf("\r\n\r\n");
  const separatorLf = separator === -1 ? raw.indexOf("\n\n") : separator;
  const cut = separatorLf === -1 ? raw.length : separatorLf;
  const headerBlock = raw.slice(0, cut);
  let body = raw.slice(cut).replace(/^\r?\n\r?\n/, "");

  const headers: Record<string, string> = {};
  let currentKey: string | null = null;
  for (const line of headerBlock.split(/\r?\n/)) {
    if (/^\s+/.test(line) && currentKey) {
      headers[currentKey] += ` ${line.trim()}`;
      continue;
    }
    const m = line.match(/^([\w-]+):\s*(.*)$/);
    if (m) {
      currentKey = m[1].toLowerCase();
      headers[currentKey] = m[2];
    }
  }

  // crude text extraction: strip multipart markers, prefer plain text
  const boundaryMatch = headerBlock.match(/boundary="?([^"\r\n;]+)"?/i);
  if (boundaryMatch) {
    const parts = body.split(`--${boundaryMatch[1]}`);
    const plain = parts.find((p) => /content-type:\s*text\/plain/i.test(p));
    if (plain) {
      const ps = plain.indexOf(/\r?\n\r?\n/.source) >= 0 ? plain.search(/\r?\n\r?\n/) : 0;
      body = plain.slice(ps).trim();
    }
  }
  if (/content-type:\s*text\/html|<html/i.test(body)) {
    body = body
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
  }

  return { headers, text: body.slice(0, 8000) };
}
