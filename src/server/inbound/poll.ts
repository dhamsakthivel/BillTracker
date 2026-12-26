import "server-only";
import { Resend } from "resend";
import { activeAddress, requireHousehold } from "../data/households";
import { matchingLocalParts } from "./parse";
import { processReceivedEmail, type ReceivedMail } from "./process";

const lastPoll = new Map<string, number>();

export function mailConfigured() {
  return (process.env.RESEND_API_KEY?.trim() ?? "") !== "";
}

export async function pollHouseholdMail(force = false) {
  if (!mailConfigured()) return { checked: false, found: 0 };
  const household = await requireHousehold();
  const localPart = await activeAddress();
  if (!localPart) return { checked: true, found: 0 };
  const now = Date.now();
  const previous = lastPoll.get(household.id) ?? 0;
  if (!force && now - previous < 20_000) return { checked: true, found: 0 };
  lastPoll.set(household.id, now);

  const resend = new Resend(process.env.RESEND_API_KEY);
  const listed = await resend.emails.receiving.list({ limit: 100 });
  if (listed.error || !listed.data) {
    const detail =
      listed.error && typeof listed.error === "object" && "message" in listed.error
        ? String(listed.error.message)
        : "Could not check for new mail";
    throw new Error(detail);
  }

  let found = 0;
  for (const item of listed.data.data ?? []) {
    const recipients = [...(item.to ?? []), ...(item.received_for ?? [])];
    if (recipients.length > 0 && !matchingLocalParts(recipients).includes(localPart)) continue;
    const full = await resend.emails.receiving.get(item.id);
    if (full.error || !full.data) continue;
    const result = await processReceivedEmail(full.data as ReceivedMail);
    if (result !== "duplicate") found += 1;
  }
  return { checked: true, found };
}
