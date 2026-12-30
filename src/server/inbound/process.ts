import "server-only";
import { extractBillFields } from "@/lib/bill-fields";
import { categoryFromBillerName } from "@/lib/category";
import { db } from "../db";
import { closeOpenConfirmations, safeConfirmUrl } from "../data/confirmations";
import { confirmGoogleForwarding } from "../gmail/confirm";
import { finishGmailFilterSetupFor } from "../gmail/setup";
import {
  billerName,
  forwardedBiller,
  cleanMailText,
  displayMailText,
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
  const existing = inserted.rowCount
    ? null
    : await db().query("select state from public.inbound_emails where resend_email_id = $1", [mail.id]);
  const googleMail = isGoogleForwardingMail(mail.from, mail.subject ?? "");
  const alreadyProcessed = existing?.rows[0]?.state === "processed";

  const household = await findHousehold(mail);
  if (!household) {
    if (alreadyProcessed) return "duplicate";
    await mark(mail.id, null, "dropped", null);
    return "unknown";
  }

  if (alreadyProcessed && !googleMail) {
    await refreshSavedMail(mail, household.id);
    return "duplicate";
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
  const display = displayMailText(mail.text, mail.html);
  const cleaned = cleanMailText(mail.text, mail.html);
  const dmarc = dmarcResult(mail);
  await db().query("update public.inbound_emails set body_text = $2 where resend_email_id = $1", [
    mail.id,
    display || subject || null,
  ]);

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
    try {
      if (await confirmGoogleForwarding(confirmUrl)) {
        await closeOpenConfirmations(household.id);
        await finishGmailFilterSetupFor(household.id);
      }
    } catch (error) {
      console.error(error);
    }
    return "confirmation";
  }

  const from = parseAddress(mail.from);
  const members = await db().query("select email from public.household_members where household_id = $1", [household.id]);
  const handForwarded = Boolean(from && members.rows.some((row) => String(row.email).toLowerCase() === from.email));
  const reason = reviewReason({ handForwarded, dmarc });
  const quote = display || subject || "No text was saved.";
  const emailRow = await db().query("select id from public.inbound_emails where resend_email_id = $1", [mail.id]);
  const name = handForwarded ? forwardedBiller(display || cleaned, billerName(mail.from)) : billerName(mail.from);
  const fields = extractBillFields(`${subject}\n${display || cleaned}`);
  await db().query(
    `insert into public.bills
      (household_id, biller_name, amount_due_cents, currency, due_on, payment_state, source, needs_review, review_reason, source_quote, inbound_email_id, category, category_locked)
     values ($1, $2, $3, 'CAD', $4, 'unconfirmed', $5, true, $6, $7, $8, $9, false)`,
    [
      household.id,
      name,
      fields.amountDueCents,
      fields.dueOn,
      handForwarded ? "forwarded" : "inbound",
      reason,
      quote,
      emailRow.rows[0]?.id ?? null,
      categoryFromBillerName(name),
    ],
  );
  await mark(mail.id, household.id, "processed", dmarc === "pass" ? "new" : "unverified");
  return "review";
}

async function refreshSavedMail(mail: ReceivedMail, householdId: string) {
  const display = displayMailText(mail.text, mail.html);
  const cleaned = cleanMailText(mail.text, mail.html);
  const quote = display || mail.subject || "";
  if (!quote) return;

  const emailRow = await db().query(
    "select id, created_at from public.inbound_emails where resend_email_id = $1",
    [mail.id],
  );
  const emailId = emailRow.rows[0]?.id ? String(emailRow.rows[0].id) : null;
  if (!emailId) return;
  await db().query("update public.inbound_emails set body_text = $2, household_id = coalesce(household_id, $3) where id = $1", [
    emailId,
    quote,
    householdId,
  ]);

  const linked = await db().query(
    "select id, biller_name, source, category_locked from public.bills where household_id = $1 and inbound_email_id = $2",
    [householdId, emailId],
  );
  const candidates = linked.rowCount
    ? linked.rows
    : (
        await db().query(
          `select id, biller_name, source, source_quote, created_at, category_locked from public.bills
           where household_id = $1
             and inbound_email_id is null
             and source in ('inbound', 'forwarded')
             and source_quote is not null
           order by created_at`,
          [householdId],
        )
      ).rows;
  const emailAt = new Date(String(emailRow.rows[0].created_at)).getTime();
  const bill =
    linked.rows[0] ??
    candidates
      .filter((row) => quoteMatches(String(row.source_quote ?? ""), quote))
      .sort((left, right) => {
        const leftGap = Math.abs(new Date(String(left.created_at)).getTime() - emailAt);
        const rightGap = Math.abs(new Date(String(right.created_at)).getTime() - emailAt);
        return leftGap - rightGap;
      })[0];
  if (!bill) return;

  const from = parseAddress(mail.from);
  const members = await db().query("select email from public.household_members where household_id = $1", [householdId]);
  const handForwarded = Boolean(from && members.rows.some((row) => String(row.email).toLowerCase() === from.email));
  const currentName = String(bill.biller_name ?? "");
  const nextName =
    handForwarded || String(bill.source) === "forwarded"
      ? forwardedBiller(display || cleaned, currentName)
      : currentName;
  const rename = /^Date:/i.test(currentName) && nextName !== currentName;
  const relock = rename && !bill.category_locked;
  await db().query(
    `update public.bills
     set source_quote = $3, inbound_email_id = $4,
         biller_name = case when $5 then $6 else biller_name end,
         category = case when $7 then $8 else category end
     where id = $1 and household_id = $2`,
    [bill.id, householdId, quote, emailId, rename, nextName, relock, categoryFromBillerName(nextName)],
  );
}

function quoteMatches(saved: string, full: string) {
  const loose = (value: string) => value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const savedText = loose(saved);
  const fullText = loose(full);
  if (!savedText || !fullText) return false;
  return (
    fullText.startsWith(savedText) ||
    fullText.includes(savedText.slice(0, 80)) ||
    fullText.includes(savedText.slice(-80))
  );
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
