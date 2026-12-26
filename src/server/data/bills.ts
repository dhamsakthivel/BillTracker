import "server-only";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../auth";
import { requireHousehold } from "./households";

export type BillRow = {
  id: string;
  biller_name: string;
  amount_due_cents: number | null;
  currency: string;
  due_on: string | null;
  payment_state: "unconfirmed" | "autopay_expected" | "confirmed" | "matched";
  needs_review: boolean;
  review_reason: string | null;
  source_quote: string | null;
  assignee_id: string | null;
  autopay: boolean;
  dismissed_at: string | null;
  confirmed_at: string | null;
  source: string;
};

const billInput = z.object({
  billerName: z.string().trim().min(1).max(80),
  amount: z.string().trim().optional(),
  currency: z.string().trim().length(3).default("CAD"),
  dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  autopay: z.boolean().optional(),
});

function centsFrom(amount?: string) {
  if (!amount) return null;
  const value = Number(amount.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(value) || value < 0 || value > 100000) throw new Error("Enter an amount up to 100000");
  return Math.round(value * 100);
}

export async function listBills() {
  const household = await requireHousehold();
  const result = await db().query(
    `select id, biller_name, amount_due_cents::int as amount_due_cents, currency, due_on::text, payment_state, needs_review,
            review_reason, source_quote, assignee_id, autopay, dismissed_at, confirmed_at::text as confirmed_at, source
     from public.bills
     where household_id = $1 and dismissed_at is null
     order by due_on nulls first, biller_name`,
    [household.id],
  );
  return result.rows as BillRow[];
}

export async function getBill(id: string) {
  const household = await requireHousehold();
  const result = await db().query(
    `select id, biller_name, amount_due_cents::int as amount_due_cents, currency, due_on::text, payment_state, needs_review,
            review_reason, source_quote, assignee_id, autopay, dismissed_at, confirmed_at::text as confirmed_at, source
     from public.bills
     where household_id = $1 and id = $2`,
    [household.id, id],
  );
  return (result.rows[0] as BillRow | undefined) ?? null;
}

export async function addBill(input: unknown) {
  const user = await requireUser();
  const household = await requireHousehold();
  const data = billInput.parse(input);
  const result = await db().query(
    `insert into public.bills
      (household_id, biller_name, amount_due_cents, currency, due_on, autopay, payment_state, source, needs_review)
     values ($1, $2, $3, $4, $5, $6, $7, 'manual', false)
     returning id`,
    [
      household.id,
      data.billerName,
      centsFrom(data.amount),
      data.currency.toUpperCase(),
      data.dueOn || null,
      Boolean(data.autopay),
      data.autopay ? "autopay_expected" : "unconfirmed",
    ],
  );
  await db().query(
    "insert into public.audit_log (household_id, actor_id, action, entity, entity_id) values ($1, $2, 'create', 'bill', $3)",
    [household.id, user.id, result.rows[0].id],
  );
  return String(result.rows[0].id);
}

export async function updateBill(id: string, input: unknown) {
  const household = await requireHousehold();
  const data = billInput.parse(input);
  const result = await db().query(
    `update public.bills
     set biller_name = $3, amount_due_cents = $4, currency = $5, due_on = $6, autopay = $7,
         needs_review = false, review_reason = null
     where id = $1 and household_id = $2 and dismissed_at is null`,
    [
      id,
      household.id,
      data.billerName,
      centsFrom(data.amount),
      data.currency.toUpperCase(),
      data.dueOn || null,
      Boolean(data.autopay),
    ],
  );
  if (!result.rowCount) throw new Error("Bill not found");
}

export async function markPaid(id: string) {
  const user = await requireUser();
  const household = await requireHousehold();
  const result = await db().query(
    `update public.bills
     set payment_state = 'confirmed', confirmed_by = $3, confirmed_at = now()
     where id = $1 and household_id = $2 and dismissed_at is null
     returning id`,
    [id, household.id, user.id],
  );
  if (!result.rowCount) throw new Error("Bill not found");
}

export async function undoPaid(id: string) {
  const household = await requireHousehold();
  await db().query(
    `update public.bills
     set payment_state = case when autopay then 'autopay_expected' else 'unconfirmed' end,
         confirmed_by = null, confirmed_at = null
     where id = $1 and household_id = $2 and payment_state = 'confirmed'`,
    [id, household.id],
  );
}

export async function dismissBill(id: string) {
  const household = await requireHousehold();
  await db().query(
    "update public.bills set dismissed_at = now() where id = $1 and household_id = $2",
    [id, household.id],
  );
}

export async function assignBill(id: string, assigneeId: string | null) {
  const household = await requireHousehold();
  if (assigneeId) {
    const member = await db().query(
      "select 1 from public.household_members where household_id = $1 and user_id = $2",
      [household.id, assigneeId],
    );
    if (!member.rowCount) throw new Error("That person is not in this household");
  }
  await db().query(
    "update public.bills set assignee_id = $3 where id = $1 and household_id = $2",
    [id, household.id, assigneeId],
  );
}

export async function confirmReview(id: string) {
  const household = await requireHousehold();
  const bill = await getBill(id);
  if (!bill) throw new Error("Bill not found");
  if (bill.amount_due_cents === null || !bill.due_on) {
    throw new Error("Add the amount and due date before confirming");
  }
  await db().query(
    `update public.bills set needs_review = false, review_reason = null
     where id = $1 and household_id = $2`,
    [id, household.id],
  );
}

export async function seedSampleBills() {
  const household = await requireHousehold();
  const existing = await db().query("select 1 from public.bills where household_id = $1 limit 1", [household.id]);
  if (existing.rowCount) return;
  await db().query(
    `insert into public.bills
      (household_id, biller_name, amount_due_cents, currency, due_on, payment_state, needs_review, review_reason, source_quote, source, autopay)
     values
      ($1, 'Hydro One', 14210, 'CAD', current_date + 5, 'unconfirmed', false, null, null, 'manual', false),
      ($1, 'City Water', 6840, 'CAD', current_date - 2, 'unconfirmed', false, null, null, 'manual', false),
      ($1, 'Bell', null, 'CAD', null, 'unconfirmed', true, 'The amount was missing', 'Your statement is ready.', 'forwarded', false)`,
    [household.id],
  );
  await db().query(
    `insert into public.subscriptions (household_id, name, amount_cents, currency, cadence, state)
     values ($1, 'Music stream', 1199, 'CAD', 'monthly', 'active')`,
    [household.id],
  );
}
