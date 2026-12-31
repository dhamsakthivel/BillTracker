import Link from "next/link";
import { redirect } from "next/navigation";
import { LoadError, loadErrorDetail, loadErrorMessage } from "@/components/LoadError";
import { CopyAddress } from "@/components/CopyAddress";
import { StatusBadge } from "@/components/StatusBadge";
import { todayInZone, formatDue } from "@/lib/dates";
import { formatMoney, totalsByCurrency } from "@/lib/money";
import { billLabel } from "@/lib/status";
import { summarizeMonth } from "@/lib/summary";
import { splitConfirmedMonth } from "@/lib/spend";
import { MonthSplit } from "@/components/MonthSplit";

export default async function HomePage() {
  let membership;
  let bills;
  let subs;
  let address = "";
  let mailError = "";
  let gmailReady = false;
  try {
    const { activeAddress, getMembership } = await import("@/server/data/households");
    const { inboundDomain } = await import("@/server/inbound/parse");
    membership = await getMembership();
    if (!membership) redirect("/onboarding");
    const localPart = await activeAddress();
    address = localPart ? `${localPart}@${inboundDomain()}` : "";
    const { gmailConfigured } = await import("@/server/gmail/oauth");
    gmailReady = gmailConfigured();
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
  const summary = summarizeMonth(
    bills.map((bill) => ({
      ...toStatus(bill),
      amountDueCents: bill.amount_due_cents === null ? null : Number(bill.amount_due_cents),
      currency: bill.currency,
      confirmedAt: bill.confirmed_at,
    })),
    today,
    membership.timezone,
  );
  const open = bills.filter((bill) => billLabel(toStatus(bill), today) !== "Paid");
  const soon = open.filter((bill) => {
    if (!bill.due_on) return true;
    return bill.due_on <= addDays(today, 30);
  });
  const subTotals = totalsByCurrency(
    subs.rows.map((row) => ({ amount_due_cents: Number(row.amount_cents), currency: String(row.currency) })),
  );
  const spend = splitConfirmedMonth(
    bills.map((bill) => ({
      ...toStatus(bill),
      id: bill.id,
      billerName: bill.biller_name,
      amountDueCents: bill.amount_due_cents === null ? null : Number(bill.amount_due_cents),
      currency: bill.currency,
      confirmedAt: bill.confirmed_at,
      category: bill.category,
    })),
    today,
    membership.timezone,
  );

  return (
    <div className="mx-auto max-w-3xl">
      {mailError ? <p className="mb-4 text-slate-600">Could not check for new mail. {mailError}</p> : null}
      <section className="rounded-2xl border border-[#e4e6ea] bg-[#f7f6f2] p-5">
        <p className="text-sm font-medium text-[#0b5d63]">Household check</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-2xl font-semibold">{summary.monthLabel}</h1>
          <p className="text-sm text-slate-600">A bill stays open until someone marks it paid.</p>
        </div>
        <div className="mt-5 border-l-4 border-[#0b5d63] pl-4">
          <p className="text-sm text-slate-600">Still to confirm</p>
          <p className="tabular mt-1 text-[40px] font-semibold leading-none">
            {summary.stillToConfirm.length === 0
              ? "Nothing to confirm"
              : summary.stillToConfirm.map((total) => formatMoney(total.cents, total.currency)).join(" · ")}
          </p>
          <p className="mt-2 text-sm text-slate-600">
            {summary.stillToConfirmCount === 1
              ? "1 bill has an amount and is still open."
              : `${summary.stillToConfirmCount} bills have an amount and are still open.`}
          </p>
        </div>
        <ol className="mt-5 grid gap-2 sm:grid-cols-3">
          <li>
            <Link href="/review" className="block rounded-xl border border-[#e4e6ea] bg-white px-3 py-3">
              <span className="text-sm text-slate-600">Needs review</span>
              <span className="tabular mt-1 block text-2xl font-semibold">{summary.reviewCount}</span>
            </Link>
          </li>
          <li>
            <Link href="/bills" className="block rounded-xl border border-[#e4e6ea] bg-white px-3 py-3">
              <span className="text-sm text-slate-600">Past due, not confirmed</span>
              <span className="tabular mt-1 block text-2xl font-semibold">{summary.pastDueCount}</span>
            </Link>
          </li>
          <li>
            <Link href="/bills" className="block rounded-xl border border-[#e4e6ea] bg-white px-3 py-3">
              <span className="text-sm text-slate-600">Due this week</span>
              <span className="tabular mt-1 block text-2xl font-semibold">{summary.dueThisWeekCount}</span>
            </Link>
          </li>
        </ol>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <a href="#month-split" className="rounded-xl border border-[#e4e6ea] bg-white px-3 py-3">
            <p className="text-sm text-slate-600">Confirmed this month</p>
            <p className="tabular mt-1 text-xl font-semibold">
              {summary.confirmedThisMonth.length === 0
                ? formatMoney(0, "CAD")
                : summary.confirmedThisMonth.map((total) => formatMoney(total.cents, total.currency)).join(" · ")}
            </p>
            <p className="text-sm text-slate-600">
              {summary.confirmedCount === 1 ? "1 bill marked paid" : `${summary.confirmedCount} bills marked paid`}
            </p>
          </a>
          <Link href="/subscriptions" className="rounded-xl border border-[#e4e6ea] bg-white px-3 py-3">
            <p className="text-sm text-slate-600">Subscriptions</p>
            <p className="tabular mt-1 text-xl font-semibold">
              {subTotals.length === 0
                ? formatMoney(0, "CAD")
                : subTotals.map((total) => formatMoney(total.cents, total.currency)).join(" · ")}
            </p>
            <p className="text-sm text-slate-600">Listed amounts, not a payment.</p>
          </Link>
        </div>
      </section>
      {bills.length === 0 ? (
        <div className="mt-8 rounded-lg border border-[#e4e6ea] p-4">
          <h2 className="font-semibold">See your first bill</h2>
          <p className="mt-2 text-slate-600">
            {gmailReady
              ? "Connect Gmail on Setup. The app sets up bill forwarding."
              : "Forward one bill email to this address. Then open Needs review."}
          </p>
          {gmailReady ? null : address ? <p className="mt-3 break-all font-medium">{address}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {gmailReady ? (
              <Link href="/setup" className="inline-flex items-center rounded-lg bg-[#0b5d63] px-3 text-white">
                Open Setup
              </Link>
            ) : address ? (
              <CopyAddress address={address} />
            ) : null}
            <Link href="/review" className="inline-flex items-center rounded-lg border border-[#e4e6ea] px-3">
              Open Needs review
            </Link>
          </div>
          <form action="/forms" method="post" className="mt-4">
            <input type="hidden" name="intent" value="sample" />
            <input type="hidden" name="back" value="/home" />
            <button className="rounded-lg border border-[#e4e6ea] px-3">Load sample bills</button>
          </form>
        </div>
      ) : (
        <>
        <MonthSplit spend={spend} />
        <section className="mt-8">
          <h2 className="font-semibold">Still open</h2>
          {soon.length === 0 ? (
            <p className="mt-3 text-slate-600">No open bills in the next 30 days.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#e4e6ea] rounded-lg border border-[#e4e6ea]">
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
        </section>
        </>
      )}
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
