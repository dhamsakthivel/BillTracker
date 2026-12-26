import Link from "next/link";
import { redirect } from "next/navigation";
import { LoadError, loadErrorDetail, loadErrorMessage } from "@/components/LoadError";
import { StatusBadge } from "@/components/StatusBadge";
import { todayInZone, formatDue } from "@/lib/dates";
import { formatMoney, totalsByCurrency } from "@/lib/money";
import { billLabel } from "@/lib/status";

export default async function HomePage() {
  let membership;
  let bills;
  let subs;
  let mailError = "";
  try {
    const { getMembership } = await import("@/server/data/households");
    membership = await getMembership();
    if (!membership) redirect("/onboarding");
    const { pollHouseholdMail } = await import("@/server/inbound/poll");
    try {
      await pollHouseholdMail();
    } catch (error) {
      console.error(error);
      mailError = error instanceof Error ? error.message : "Could not check for new mail";
    }
    const { listBills } = await import("@/server/data/bills");
    bills = await listBills();
    const { db } = await import("@/server/db");
    subs = await db().query(
      "select amount_cents, currency from public.subscriptions where household_id = $1 and state = 'active'",
      [membership.id],
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    console.error(error);
    return <LoadError message={loadErrorMessage(error)} detail={loadErrorDetail(error)} />;
  }
  const today = todayInZone(membership.timezone);
  const open = bills.filter((bill) => billLabel(toStatus(bill), today) !== "Paid");
  const reviewCount = bills.filter((bill) => bill.needs_review).length;
  const soon = open.filter((bill) => {
    if (!bill.due_on) return true;
    return bill.due_on <= addDays(today, 30);
  });
  const totals = totalsByCurrency(soon);
  const subTotals = totalsByCurrency(
    subs.rows.map((row) => ({ amount_due_cents: Number(row.amount_cents), currency: String(row.currency) })),
  );

  return (
    <div className="mx-auto max-w-3xl">
      {mailError ? <p className="mb-4 text-slate-600">Could not check for new mail. {mailError}</p> : null}
      {reviewCount > 0 ? (
        <Link href="/review" className="mb-4 block rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-violet-900">
          {reviewCount === 1 ? "1 bill needs review" : `${reviewCount} bills need review`}
        </Link>
      ) : null}
      <p className="text-sm text-slate-500">Not yet confirmed, next 30 days</p>
      <p className="tabular mt-1 text-[40px] font-semibold leading-none">
        {totals.length === 0 ? "Nothing due" : totals.map((total) => formatMoney(total.cents, total.currency)).join(" · ")}
      </p>
      {bills.length === 0 ? (
        <div className="mt-8 rounded-lg border border-[#e4e6ea] p-4">
          <p>No bills yet. Forward one to see it here.</p>
          <form action="/forms" method="post" className="mt-3">
            <input type="hidden" name="intent" value="sample" />
            <input type="hidden" name="back" value="/home" />
            <button className="rounded-lg border border-[#e4e6ea] px-3">Load sample bills</button>
          </form>
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-[#e4e6ea] rounded-lg border border-[#e4e6ea]">
          {soon.map((bill) => (
            <li key={bill.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-3">
              <div>
                <Link href={`/bills/${bill.id}`} className="font-medium">
                  {bill.biller_name}
                </Link>
                <p className="tabular text-sm text-slate-600">
                  {formatMoney(bill.amount_due_cents === null ? null : Number(bill.amount_due_cents), bill.currency)} · {formatDue(bill.due_on)}
                </p>
                <StatusBadge bill={toStatus(bill)} today={today} />
              </div>
              {billLabel(toStatus(bill), today) !== "Paid" && !bill.needs_review && bill.amount_due_cents !== null && bill.due_on ? (
                <form action="/forms" method="post">
                  <input type="hidden" name="intent" value="mark-paid" />
                  <input type="hidden" name="back" value="/home" />
                  <input type="hidden" name="id" value={bill.id} />
                  <button className="rounded-lg bg-[#0b5d63] px-3 text-white">Mark paid</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <section className="mt-8">
        <h2 className="font-semibold">Subscriptions this month</h2>
        <p className="tabular mt-1 text-2xl">
          {subTotals.length === 0
            ? formatMoney(0, "CAD")
            : subTotals.map((total) => formatMoney(total.cents, total.currency)).join(" · ")}
        </p>
      </section>
    </div>
  );
}

function toStatus(bill: {
  payment_state: "unconfirmed" | "autopay_expected" | "confirmed" | "matched";
  needs_review: boolean;
  autopay: boolean;
  due_on: string | null;
  dismissed_at: string | null;
}) {
  return {
    paymentState: bill.payment_state,
    needsReview: bill.needs_review,
    autopay: bill.autopay,
    dueOn: bill.due_on,
    dismissedAt: bill.dismissed_at,
  };
}

function addDays(iso: string, days: number) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function isNextRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error && String(error.digest).startsWith("NEXT_REDIRECT");
}
