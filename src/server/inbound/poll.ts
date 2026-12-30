import "server-only";
import { Resend } from "resend";
import { activeAddress, requireHousehold } from "../data/households";
import { matchingLocalParts } from "./parse";
import { processReceivedEmail, type ReceivedMail } from "./process";

const lastPoll = new Map<string, number>();

export function mailConfigured() {
  return (process.env.RESEND_API_KEY?.trim() ?? "") !== "";
}

export function addressList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value === "string" && value.trim()) return [value];
  return [];
}

export async function pollHouseholdMail(force = false) {
  if (!mailConfigured()) return { checked: false, found: 0, bills: 0, confirmation: false };
  const household = await requireHousehold();
  const localPart = await activeAddress();
  if (!localPart) return { checked: true, found: 0, bills: 0, confirmation: false };
  const now = Date.now();
  const previous = lastPoll.get(household.id) ?? 0;
  if (!force && now - previous < 20_000) return { checked: true, found: 0, bills: 0, confirmation: false };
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
  let bills = 0;
  let confirmation = false;
  for (const item of listed.data.data ?? []) {
    const full = await resend.emails.receiving.get(item.id);
    if (full.error || !full.data) continue;
    const mail = full.data as ReceivedMail;
    const recipients = [
      ...addressList(mail.to),
      ...addressList(mail.received_for),
      ...addressList(item.to),
      ...addressList("received_for" in item ? item.received_for : []),
    ];
    if (recipients.length > 0 && !matchingLocalParts(recipients).includes(localPart)) continue;
    const result = await processReceivedEmail({
      ...mail,
      to: addressList(mail.to),
      received_for: addressList(mail.received_for),
    });
    if (result !== "duplicate") found += 1;
    if (result === "review") bills += 1;
    if (result === "confirmation") confirmation = true;
  }
  return { checked: true, found, bills, confirmation };
}
