import { safeConfirmUrl } from "./gmail-confirm-url";

export function googleConfirmRequestUrl(value: string) {
  const safe = safeConfirmUrl(value);
  if (!safe) return null;
  const url = new URL(safe);
  url.pathname = url.pathname.replace(/\[/g, "%5B").replace(/\]/g, "%5D");
  return url.toString();
}

export function confirmationLooksAccepted(html: string) {
  return /confirmation success|successfully confirmed|forwarding request has been confirmed|has been confirmed|confirmed the forwarding/i.test(
    html,
  );
}

export function extractConfirmForm(html: string, pageUrl: string) {
  const formMatch = html.match(/<form\b[^>]*>[\s\S]*?<\/form>/i);
  if (!formMatch) return null;
  const form = formMatch[0];
  if (!/confirm/i.test(form) && !/confirm/i.test(html)) return null;
  const actionMatch = form.match(/\baction\s*=\s*["']([^"']+)["']/i);
  const action = new URL(actionMatch?.[1] || pageUrl, pageUrl);
  if (action.protocol !== "https:") return null;
  if (action.hostname !== "mail.google.com" && action.hostname !== "mail-settings.google.com") return null;
  const body = new URLSearchParams();
  for (const input of form.matchAll(/<input\b[^>]*>/gi)) {
    const tag = input[0];
    const name = tag.match(/\bname\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!name) continue;
    const type = tag.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? "text";
    if (type === "submit" || type === "button" || type === "image") continue;
    const value = tag.match(/\bvalue\s*=\s*["']([^"']*)["']/i)?.[1] ?? "";
    body.set(name, value);
  }
  return { action: action.toString(), body: body.toString() };
}
