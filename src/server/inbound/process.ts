import "server-only";
import { db } from "../db";
import { safeConfirmUrl } from "../data/confirmations";
import {
  billerName,
  forwardedBiller,
  cleanMailText,
  dmarcResult,
  extractConfirmCode,
  extractConfirmUrl,
  isGoogleForwardingMail,
  matchingLocalParts,
  parseAddress,
  reviewReason,
} from "./parse";

export type ReceivedMail = {
  id: string;
  from: string;
  to?: string[] | null;
  received_for?: string[] | null;
  subject?: string | null;
  text?: string | null;
  html?: string | null;
  headers?: Record<string, string> | null;
  authentication?: { dmarc?: string | null } | null;
};

export async function processReceivedEmail(mail: ReceivedMail, svixId?: string) {
  const inserted = await db().query(
    `insert into public.inbound_emails (resend_email_id, svix_id, from_address, subject, auth_result, state)
     values ($1, $2, $3, $4, $5, 'received')
     on conflict (resend_email_id) do nothing
     returning id`,
    [mail.id, svixId ?? null, mail.from, mail.subject ?? null, mail.authentication?.dmarc ?? null],
  );
  if (!inserted.rowCount) {
    const existing = await db().query(
      "select state from public.inbound_emails where resend_email_id = $1",
      [mail.id],
    );
    const google = isGoogleForwardingMail(mail.from, mail.subject ?? "");
    if (existing.rows[0]?.state === "processed" && !google) return "duplicate";
  }

  const household = await findHousehold(mail);
  if (!household) {
    await mark(mail.id, null, "dropped", null);
    return "unknown";
  }

  const recent = await db().query(
    `select count(*)::int as count from public.inbound_emails
     where household_id = $1 and created_at > now() - interval '1 day' and state <> 'dropped'`,
    [household.id],
  );
  if (Number(recent.rows[0]?.count ?? 0) >= 60) {
    await mark(mail.id, household.id, "dropped", "limit");
    return "limit";
  }

  const subject = mail.subject ?? "";
  const cleaned = cleanMailText(mail.text, mail.html);
  const dmarc = dmarcResult(mail);

  if (isGoogleForwardingMail(mail.from, subject)) {
    const confirmUrl =
      dmarc === "fail"
        ? null
        : extractConfirmUrl(`${mail.text ?? ""}\n${mail.html ?? ""}\n${cleaned}`);
    if (!confirmUrl) {
      await mark(mail.id, household.id, "dropped", "unverified");
      return "ignored-confirmation";
    }
    const prior = await db().query(
      `select confirm_url, expires_at > now() as open
       from public.forwarding_confirmations
       where household_id = $1`,
      [household.id],
    );
    const validOpen = prior.rows.some((row) => row.open && safeConfirmUrl(String(row.confirm_url)));
    const hadValid = prior.rows.some((row) => safeConfirmUrl(String(row.confirm_url)));
    if (!validOpen && !hadValid) {
      await db().query(
        `insert into public.forwarding_confirmations (household_id, confirm_url, confirmation_code, expires_at)
         values ($1, $2, $3, now() + interval '1 hour')`,
        [household.id, confirmUrl, extractConfirmCode(`${subject} ${cleaned}`)],
      );
    }
    await mark(mail.id, household.id, "processed", "trusted");
    return "confirmation";
  }

  const from = parseAddress(mail.from);
  const members = await db().query("select email from public.household_members where household_id = $1", [household.id]);
  const handForwarded = Boolean(from && members.rows.some((row) => String(row.email).toLowerCase() === from.email));
  const reason = reviewReason({ handForwarded, dmarc });
  const quote = (cleaned || subject || "No text was saved.").slice(0, 400);
  await db().query(
    `insert into public.bills
      (household_id, biller_name, amount_due_cents, currency, due_on, payment_state, source, needs_review, review_reason, source_quote)
     values ($1, $2, null, 'CAD', null, 'unconfirmed', $3, true, $4, $5)`,
    [
      household.id,
      handForwarded ? forwardedBiller(cleaned, billerName(mail.from)) : billerName(mail.from),
      handForwarded ? "forwarded" : "inbound",
      reason,
      quote,
    ],
  );
  await mark(mail.id, household.id, "processed", dmarc === "pass" ? "new" : "unverified");
  return "review";
}

async function findHousehold(mail: ReceivedMail) {
  const locals = matchingLocalParts([...(mail.received_for ?? []), ...(mail.to ?? [])]);
  if (locals.length !== 1) return null;
  const result = await db().query(
    `select household_id from public.inbound_addresses
     where active = true and local_part = $1`,
    [locals[0]],
  );
  if (result.rowCount !== 1) return null;
  return { id: String(result.rows[0].household_id) };
}

async function mark(emailId: string, householdId: string | null, state: string, trust: string | null) {
  await db().query(
    `update public.inbound_emails
     set household_id = $2, state = $3, trust = $4, attempts = attempts + 1
     where resend_email_id = $1`,
    [emailId, householdId, state, trust],
  );
}
