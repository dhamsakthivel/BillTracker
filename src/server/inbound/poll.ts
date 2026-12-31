import "server-only";
import { Resend } from "resend";
import {
  MAIL_FETCH_LIMIT,
  MAIL_LIST_LIMIT,
  addressList,
  mailIdsToFetch,
  mailRecipients,
} from "@/lib/mail-poll";
import { db } from "../db";
import { activeAddress, requireHousehold } from "../data/households";
import { matchingLocalParts } from "./parse";
import { processReceivedEmail, type ReceivedMail } from "./process";

const lastPoll = new Map<string, number>();

export function mailConfigured() {
  return (process.env.RESEND_API_KEY?.trim() ?? "") !== "";
}

export { addressList };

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
  const listed = await resend.emails.receiving.list({ limit: MAIL_LIST_LIMIT });
  if (listed.error || !listed.data) {
    const detail =
      listed.error && typeof listed.error === "object" && "message" in listed.error
        ? String(listed.error.message)
        : "Could not check for new mail";
    throw new Error(detail);
  }

  const items = listed.data.data ?? [];
  const processedIds = await processedMailIds(items.map((item) => item.id));
  const fetchIds = new Set(mailIdsToFetch(items, localPart, processedIds, MAIL_FETCH_LIMIT));

  let found = 0;
  let bills = 0;
  let confirmation = false;
  for (const item of items) {
    if (!fetchIds.has(item.id)) continue;
    const full = await resend.emails.receiving.get(item.id);
    if (full.error || !full.data) continue;
    const mail = full.data as ReceivedMail;
    const recipients = [...mailRecipients(mail), ...mailRecipients(item)];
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

async function processedMailIds(ids: string[]) {
  if (ids.length === 0) return new Set<string>();
  const result = await db().query(
    `select resend_email_id from public.inbound_emails
     where resend_email_id = any($1::text[]) and state = 'processed'`,
    [ids],
  );
  return new Set(result.rows.map((row) => String(row.resend_email_id)));
}
