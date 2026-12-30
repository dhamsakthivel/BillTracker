export function safeConfirmUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.hostname !== "mail-settings.google.com" && url.hostname !== "mail.google.com") return null;
    if (!url.pathname.startsWith("/mail/vf-") || url.pathname === "/mail/vf-") return null;
    return url.toString();
  } catch {
    return null;
  }
}
