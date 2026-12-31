import "server-only";
import {
  confirmationLooksAccepted,
  extractConfirmForm,
  googleConfirmRequestUrl,
} from "@/lib/gmail-confirm";

export async function confirmGoogleForwarding(confirmUrl: string) {
  const target = googleConfirmRequestUrl(confirmUrl);
  if (!target) return false;
  const first = await fetch(target, { redirect: "follow" });
  const html = await first.text();
  if (confirmationLooksAccepted(html)) return true;
  const form = extractConfirmForm(html, first.url || target);
  if (!form) return false;
  const posted = await fetch(form.action, {
    method: "POST",
    redirect: "follow",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form.body,
  });
  return confirmationLooksAccepted(await posted.text());
}
