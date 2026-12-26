export const INBOUND_DOMAIN_DEFAULT = "kiarpi.resend.app";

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

export function cleanMailText(text: string | null | undefined, html: string | null | undefined) {
  const source = (text && text.trim()) || html || "";
  return source
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractConfirmUrl(text: string) {
  const matches = text.match(/https:\/\/[^\s"'<>]+/gi) ?? [];
  for (const raw of matches) {
    try {
      const url = new URL(raw.replace(/[).,]+$/, ""));
      if (url.protocol !== "https:") continue;
      if (url.hostname === "mail.google.com" || url.hostname === "mail-settings.google.com") {
        return url.toString();
      }
    } catch {
      continue;
    }
  }
  return null;
}

export function extractConfirmCode(text: string) {
  const match = text.match(/\b(\d{6,12})\b/);
  return match?.[1] ?? null;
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
