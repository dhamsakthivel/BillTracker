export const INBOUND_DOMAIN_DEFAULT = "bills.myworldwisdom.com";

export function inboundDomain() {
  return (process.env.INBOUND_DOMAIN?.trim() || INBOUND_DOMAIN_DEFAULT).toLowerCase();
}

export type ParsedAddress = { email: string; domain: string; name: string };

export function parseAddress(value: string): ParsedAddress | null {
  const trimmed = value.trim();
  const angled = trimmed.match(/^(.*)<([^>]+)>$/);
  const email = (angled ? angled[2] : trimmed).trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at <= 0 || at === email.length - 1) return null;
  const name = (angled ? angled[1] : "").replace(/^["']|["']$/g, "").trim();
  return { email, domain: email.slice(at + 1), name };
}

export function householdLocalPart(address: string, domain = inboundDomain()) {
  const parsed = parseAddress(address);
  if (!parsed || parsed.domain !== domain) return null;
  return parsed.email.slice(0, parsed.email.lastIndexOf("@"));
}

export function matchingLocalParts(addresses: string[], domain = inboundDomain()) {
  const parts = new Set<string>();
  for (const address of addresses) {
    const local = householdLocalPart(address, domain);
    if (local) parts.add(local);
  }
  return [...parts];
}

function decodeMailEntities(value: string) {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)));
}

function htmlToMailText(html: string) {
  return decodeMailEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/\s*(p|div|tr|h[1-6]|li|table|section|header|footer|blockquote)\s*>/gi, "\n")
      .replace(/<\/?[a-zA-Z][^>]*>/g, (tag) => (/^<\/?[^@\s>]+@[^@\s>]+\.[^@\s>]+>$/.test(tag) ? tag : " ")),
  );
}

function tidyMailLines(value: string) {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[^\S\n]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function displayMailText(text: string | null | undefined, html: string | null | undefined) {
  const plain = text?.trim() ? tidyMailLines(htmlToMailText(text)) : "";
  const rich = html?.trim() ? tidyMailLines(htmlToMailText(html)) : "";
  if (rich.length > plain.length) return rich;
  return plain || rich;
}

export function cleanMailText(text: string | null | undefined, html: string | null | undefined) {
  return displayMailText(text, html).replace(/\s+/g, " ").trim();
}

export function unwrapMail(text: string) {
  let current = text.replace(/=\r?\n/g, "");
  const wrapped =
    /(https:\/\/(?:mail-settings\.google\.com|mail\.google\.com)\/mail\/(?:vf|uf)-[^\s"'<>]*)(?:\r?\n[ \t]*|[ \t]+)(?!https:)([A-Za-z0-9%._~:/?#[\]@!$&'()*+,;=-]+)/gi;
  for (let i = 0; i < 12; i += 1) {
    const next = current.replace(wrapped, (full, head: string, tail: string) => {
      if (/[%=-]$/.test(head) || /[%\d]/.test(tail)) return `${head}${tail}`;
      return full;
    });
    if (next === current) break;
    current = next;
  }
  return current;
}

export function extractConfirmUrl(text: string) {
  const matches = unwrapMail(text).match(/https:\/\/[^\s"'<>]+/gi) ?? [];
  for (const raw of matches) {
    try {
      const url = new URL(raw.replace(/[).,]+$/, ""));
      if (url.protocol !== "https:") continue;
      if (
        (url.hostname === "mail.google.com" || url.hostname === "mail-settings.google.com") &&
        url.pathname.startsWith("/mail/vf-") &&
        url.pathname !== "/mail/vf-"
      ) {
        return url.toString();
      }
    } catch {
      continue;
    }
  }
  return null;
}

export function extractConfirmCode(text: string) {
  const labeled = text.match(/confirmation code:\s*(\d{6,12})/i);
  if (labeled) return labeled[1];
  const subject = text.match(/\(#(\d{6,12})\)/);
  if (subject) return subject[1];
  const match = text.match(/\b(\d{6,12})\b/);
  return match?.[1] ?? null;
}

export function dmarcResult(mail: {
  authentication?: { dmarc?: string | null } | null;
  headers?: Record<string, string> | null;
}) {
  const direct = mail.authentication?.dmarc?.trim().toLowerCase();
  if (direct) return direct;
  const header = mail.headers?.["authentication-results"] ?? mail.headers?.["Authentication-Results"] ?? "";
  const match = header.match(/\bdmarc=([a-z_]+)/i);
  return match?.[1]?.toLowerCase() ?? null;
}

export function isGoogleForwardingMail(from: string, subject: string) {
  const parsed = parseAddress(from);
  return parsed?.domain === "google.com" && /forward/i.test(subject);
}

export function reviewReason(input: { handForwarded: boolean; dmarc: string | null }) {
  if (input.handForwarded) return "You forwarded this by hand. Check it before you pay.";
  if (input.dmarc !== "pass") return "The sender could not be verified.";
  return "This sender is new. Check it before you pay.";
}

export function billerName(from: string) {
  const parsed = parseAddress(from);
  const name = parsed?.name || parsed?.domain || "Forwarded bill";
  return name.slice(0, 80);
}

export function forwardedBiller(text: string, fallback: string) {
  const match = text.match(/\bFrom:\s*(.+?)\s+(?:Date|Subject|To):/i);
  if (!match) return fallback;
  const raw = match[1].trim();
  if (!raw || /^(?:date|subject|to):/i.test(raw)) return fallback;
  const parsed = parseAddress(raw.includes("@") && !raw.includes("<") ? raw : raw);
  const name = parsed?.name || raw.replace(/<[^>]+>/g, "").trim() || parsed?.domain;
  if (!name || /^(?:date|subject|to):/i.test(name)) return fallback;
  return name.slice(0, 80);
}
