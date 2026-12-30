import "server-only";
import { extractBillFields } from "@/lib/bill-fields";
import { z } from "zod";
import { BILL_CATEGORIES, categoryFromBillerName, isBillCategory } from "@/lib/category";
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
  category: string | null;
  category_locked: boolean;
};

const billInput = z.object({
  billerName: z.string().trim().min(1).max(80),
  amount: z.string().trim().optional(),
  currency: z.string().trim().length(3).default("CAD"),
  dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  autopay: z.boolean().optional(),
  category: z.enum(BILL_CATEGORIES).optional(),
});

function chosenCategory(billerName: string, category?: string) {
  if (category && isBillCategory(category)) return { category, locked: true };
  return { category: categoryFromBillerName(billerName), locked: false };
}

function centsFrom(amount?: string) {
  if (!amount) return null;
  const value = Number(amount.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(value) || value < 0 || value > 100000) throw new Error("Enter an amount up to 100000");
  return Math.round(value * 100);
}

async function fillMissingReviewFields(householdId: string) {
  const missing = await db().query(
    `select id, source_quote, amount_due_cents, due_on::text as due_on
     from public.bills
     where household_id = $1
       and needs_review = true
       and dismissed_at is null
       and source_quote is not null
       and (amount_due_cents is null or due_on is null)`,
    [householdId],
  );
  for (const row of missing.rows) {
    const fields = extractBillFields(String(row.source_quote));
    if (fields.amountDueCents == null && fields.dueOn == null) continue;
    await db().query(
      `update public.bills
       set amount_due_cents = coalesce(amount_due_cents, $3),
           due_on = coalesce(due_on, $4)
       where household_id = $1 and id = $2 and needs_review = true`,
      [householdId, row.id, fields.amountDueCents, fields.dueOn],
    );
  }
}

export async function listBills() {
  const household = await requireHousehold();
  await fillMissingReviewFields(household.id);
  const result = await db().query(
    `select id, biller_name, amount_due_cents::int as amount_due_cents, currency, due_on::text, payment_state, needs_review,
            review_reason, source_quote, assignee_id, autopay, dismissed_at, confirmed_at::text as confirmed_at, source,
            category, category_locked
     from public.bills
     where household_id = $1 and dismissed_at is null
     order by due_on nulls first, biller_name`,
    [household.id],
  );
  return result.rows as BillRow[];
}

export async function getBill(id: string) {
  const household = await requireHousehold();
  await fillMissingReviewFields(household.id);
  const result = await db().query(
    `select id, biller_name, amount_due_cents::int as amount_due_cents, currency, due_on::text, payment_state, needs_review,
            review_reason, source_quote, assignee_id, autopay, dismissed_at, confirmed_at::text as confirmed_at, source,
            category, category_locked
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
  const picked = chosenCategory(data.billerName, data.category);
  const result = await db().query(
    `insert into public.bills
      (household_id, biller_name, amount_due_cents, currency, due_on, autopay, payment_state, source, needs_review, category, category_locked)
     values ($1, $2, $3, $4, $5, $6, $7, 'manual', false, $8, $9)
     returning id`,
    [
      household.id,
      data.billerName,
      centsFrom(data.amount),
      data.currency.toUpperCase(),
      data.dueOn || null,
      Boolean(data.autopay),
      data.autopay ? "autopay_expected" : "unconfirmed",
      picked.category,
      picked.locked,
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
  const current = await getBill(id);
  if (!current) throw new Error("Bill not found");
  const guessed = categoryFromBillerName(data.billerName);
  const picked = data.category
    ? { category: data.category, locked: data.category !== guessed }
    : current.category_locked
      ? { category: current.category ?? guessed, locked: true }
      : { category: guessed, locked: false };
  const result = await db().query(
    `update public.bills
     set biller_name = $3, amount_due_cents = $4, currency = $5, due_on = $6, autopay = $7,
         needs_review = false, review_reason = null, category = $8, category_locked = $9
     where id = $1 and household_id = $2 and dismissed_at is null`,
    [
      id,
      household.id,
      data.billerName,
      centsFrom(data.amount),
      data.currency.toUpperCase(),
      data.dueOn || null,
      Boolean(data.autopay),
      picked.category,
      picked.locked,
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

export async function setBillCategory(id: string, category: string) {
  const household = await requireHousehold();
  if (!isBillCategory(category)) throw new Error("Choose a category");
  const result = await db().query(
    `update public.bills
     set category = $3, category_locked = true
     where id = $1 and household_id = $2 and dismissed_at is null
     returning id`,
    [id, household.id, category],
  );
  if (!result.rowCount) throw new Error("Bill not found");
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
      (household_id, biller_name, amount_due_cents, currency, due_on, payment_state, needs_review, review_reason, source_quote, source, autopay, category, category_locked)
     values
      ($1, 'Hydro One', 14210, 'CAD', current_date + 5, 'unconfirmed', false, null, null, 'manual', false, 'utilities', false),
      ($1, 'City Water', 6840, 'CAD', current_date - 2, 'unconfirmed', false, null, null, 'manual', false, 'utilities', false),
      ($1, 'Bell', null, 'CAD', null, 'unconfirmed', true, 'The amount was missing', 'Your statement is ready.', 'forwarded', false, 'phone_internet', false)`,
    [household.id],
  );
  await db().query(
    `insert into public.subscriptions (household_id, name, amount_cents, currency, cadence, state)
     values ($1, 'Music stream', 1199, 'CAD', 'monthly', 'active')`,
    [household.id],
  );
}
