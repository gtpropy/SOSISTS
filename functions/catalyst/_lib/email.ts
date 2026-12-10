import { connect } from "cloudflare:sockets";

/** An image referenced from the HTML body via <img src="cid:THIS_CID">. */
export interface InlineImage {
  cid: string;
  contentType: string;
  data: Uint8Array;
}

export interface EmailAttachment {
  filename: string;
  contentType: string;
  data: Uint8Array;
}

export interface EmailMessage {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text: string;
  inlineImages?: InlineImage[];
  attachments?: EmailAttachment[];
}

async function readSmtpResponse(reader: ReadableStreamDefaultReader<string>): Promise<string> {
  let buffer = "";
  // SMTP multi-line responses end on a line like "250 ..." (space, not
  // hyphen) — keep reading chunks until we see that.
  while (!/(?:^|\r\n)\d{3} [^\r\n]*\r\n$/.test(buffer)) {
    const { value, done } = await reader.read();
    if (done) throw new Error("SMTP connection closed unexpectedly");
    buffer += value;
  }
  return buffer;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000; // avoid blowing the call stack on String.fromCharCode(...bytes)
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/** MIME base64 bodies are conventionally wrapped at 76 chars per line. */
function wrapBase64(b64: string): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += 76) lines.push(b64.slice(i, i + 76));
  return lines.join("\r\n");
}

function buildMimeMessage(from: string, msg: EmailMessage): string {
  const altBoundary = `catalyst-alt-${crypto.randomUUID()}`;
  const relBoundary = `catalyst-rel-${crypto.randomUUID()}`;
  const mixedBoundary = `catalyst-mix-${crypto.randomUUID()}`;
  const toHeader = msg.toName ? `"${msg.toName.replace(/["\r\n]/g, "")}" <${msg.to}>` : msg.to;
  const inlineImages = msg.inlineImages ?? [];
  const attachments = msg.attachments ?? [];

  const headers = [
    `From: ISTS CATALYST <${from}>`,
    `To: ${toHeader}`,
    `Subject: ${msg.subject}`,
    `Date: ${new Date().toUTCString()}`,
    `MIME-Version: 1.0`,
  ];

  const alternativePart = [
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    ``,
    `--${altBoundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    ``,
    msg.text,
    ``,
    `--${altBoundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    ``,
    msg.html,
    ``,
    `--${altBoundary}--`,
  ].join("\r\n");

  let message: string;

  if (inlineImages.length === 0 && attachments.length === 0) {
    message = [...headers, alternativePart].join("\r\n");
  } else {
    const relatedPart = [
      `Content-Type: multipart/related; boundary="${relBoundary}"`,
      ``,
      `--${relBoundary}`,
      alternativePart,
      ...inlineImages.map((img) =>
        [
          `--${relBoundary}`,
          `Content-Type: ${img.contentType}`,
          `Content-Transfer-Encoding: base64`,
          `Content-ID: <${img.cid}>`,
          `Content-Disposition: inline; filename="${img.cid}"`,
          ``,
          wrapBase64(uint8ToBase64(img.data)),
        ].join("\r\n"),
      ),
      `--${relBoundary}--`,
    ].join("\r\n");

    const attachmentParts = attachments.map((att) =>
      [
        `--${mixedBoundary}`,
        `Content-Type: ${att.contentType}; name="${att.filename}"`,
        `Content-Transfer-Encoding: base64`,
        `Content-Disposition: attachment; filename="${att.filename}"`,
        ``,
        wrapBase64(uint8ToBase64(att.data)),
      ].join("\r\n"),
    );

    message = [
      ...headers,
      `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
      ``,
      `--${mixedBoundary}`,
      relatedPart,
      ...attachmentParts,
      `--${mixedBoundary}--`,
    ].join("\r\n");
  }

  // Dot-stuffing: a line starting with "." would otherwise be read by the
  // server as the end-of-DATA marker.
  return message.replace(/\r\n\./g, "\r\n..");
}

/**
 * Sends an email via Gmail SMTP (implicit TLS, port 465) using a raw TCP
 * socket — Cloudflare Pages Functions have no SMTP library available, and
 * this avoids needing a separate third-party email service account.
 *
 * No-ops silently if `creds` is incomplete (an organizer hasn't set the
 * Gmail address/app password in /catalyst/admin/config yet), so the rest
 * of the app works fine before email is set up.
 */
export async function sendEmail(creds: { user: string; pass: string }, msg: EmailMessage): Promise<void> {
  const { user, pass } = creds;
  if (!user || !pass) return;

  const socket = connect({ hostname: "smtp.gmail.com", port: 465 }, { secureTransport: "on" });
  const writer = socket.writable.getWriter();
  // TS's lib.dom types TextDecoderStream's writable side as BufferSource
  // rather than Uint8Array, which doesn't line up with ReadableStream<Uint8Array>
  // even though this is exactly its intended use at runtime.
  const reader = socket.readable
    .pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>)
    .getReader();
  const enc = new TextEncoder();

  const send = (line: string) => writer.write(enc.encode(`${line}\r\n`));
  const expect = async (okPrefix = "2") => {
    const resp = await readSmtpResponse(reader);
    const lastLine = resp.trim().split("\r\n").pop() ?? "";
    if (!lastLine.startsWith(okPrefix)) throw new Error(`SMTP error: ${resp.trim()}`);
    return resp;
  };

  try {
    await expect(); // server greeting
    await send("EHLO catalyst.sosists.pages.dev");
    await expect();
    await send("AUTH LOGIN");
    await expect("3");
    await send(btoa(user));
    await expect("3");
    await send(btoa(pass));
    await expect();
    await send(`MAIL FROM:<${user}>`);
    await expect();
    await send(`RCPT TO:<${msg.to}>`);
    await expect();
    await send("DATA");
    await expect("3");
    await writer.write(enc.encode(`${buildMimeMessage(user, msg)}\r\n.\r\n`));
    await expect();
    await send("QUIT");
  } finally {
    await writer.close().catch(() => {});
    await socket.close().catch(() => {});
  }
}
