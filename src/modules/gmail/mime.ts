import { randomBytes } from "node:crypto";

/**
 * Build an RFC 5322 email (optionally with one attachment) and return it as
 * base64url, the format Gmail's users.messages.send expects in `raw`.
 * Header values are stripped of CR/LF to prevent header injection.
 */
export interface EmailInput {
  from: string;
  to: string;
  subject: string;
  body: string; // plain text
  attachment?: { filename: string; mimeType: string; data: Buffer };
}

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i;

export function isValidEmail(s: string): boolean {
  return EMAIL_RE.test(s.trim());
}

function clean(header: string): string {
  return header.replace(/[\r\n]+/g, " ").trim();
}

/** RFC 2047 encode a header value if it contains non-ASCII characters. */
function encodeHeader(value: string): string {
  const v = clean(value);
  return /^[\x00-\x7f]*$/.test(v) ? v : `=?UTF-8?B?${Buffer.from(v, "utf8").toString("base64")}?=`;
}

/** Wrap base64 at 76 chars per line (RFC 2045). */
function wrap76(b64: string): string {
  return b64.replace(/.{1,76}/g, "$&\r\n").trimEnd();
}

export function buildRawEmail(e: EmailInput): string {
  if (!isValidEmail(e.to)) throw new Error("Invalid recipient email address.");
  const headers = [
    `From: ${clean(e.from)}`,
    `To: ${clean(e.to)}`,
    `Subject: ${encodeHeader(e.subject)}`,
    "MIME-Version: 1.0",
  ];
  const textPart = [
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(Buffer.from(e.body.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64")),
  ].join("\r\n");

  let message: string;
  if (!e.attachment) {
    message = [...headers, textPart].join("\r\n");
  } else {
    const boundary = `ap_${randomBytes(12).toString("hex")}`;
    const name = encodeHeader(e.attachment.filename.replace(/["\\]/g, "_"));
    message = [
      ...headers,
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      textPart,
      `--${boundary}`,
      `Content-Type: ${clean(e.attachment.mimeType)}; name="${name}"`,
      `Content-Disposition: attachment; filename="${name}"`,
      "Content-Transfer-Encoding: base64",
      "",
      wrap76(e.attachment.data.toString("base64")),
      `--${boundary}--`,
    ].join("\r\n");
  }
  return Buffer.from(message, "utf8").toString("base64url");
}
