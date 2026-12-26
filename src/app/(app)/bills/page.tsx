import Link from "next/link";
import { redirect } from "next/navigation";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDue, todayInZone } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { billLabel } from "@/lib/status";
import { categoryLabel, resolveCategory } from "@/lib/category";
import { pageLoadError } from "@/server/page-error";
import { listBills } from "@/server/data/bills";
import { getMembership } from "@/server/data/households";

export default async function BillsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  let membership;
  let bills;
  let mailError = "";
  try {
    membership = await getMembership();
    if (!membership) redirect("/onboarding");
    const { pollHouseholdMail } = await import("@/server/inbound/poll");
    try {
      await pollHouseholdMail();
    } catch (error) {
      console.error(error);
      mailError = error instanceof Error ? error.message : "Could not check for new mail";
    }
    bills = await listBills();
  } catch (error) {
    return pageLoadError(error);
  }
  const { tab = "pay" } = await searchParams;
  const today = todayInZone(membership.timezone);
  const shown = bills.filter((bill) => {
    const label = billLabel(
      {
        paymentState: bill.payment_state,
        needsReview: bill.needs_review,
        autopay: bill.autopay,
        dueOn: bill.due_on,
        dismissedAt: bill.dismissed_at,
      },
      today,
    );
    if (tab === "review") return bill.needs_review;
    if (tab === "paid") return label === "Paid";
    return label !== "Paid" && !bill.needs_review;
  });

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Bills</h1>
        <Link href="/bills/new" className="rounded-lg bg-[#0b5d63] px-3 text-white">
          Add
        </Link>
      </div>
      <div className="mt-4 flex gap-2">
        {[
          ["pay", "To pay"],
          ["review", "Needs review"],
          ["paid", "Paid"],
        ].map(([key, label]) => (
          <Link
            key={key}
            href={`/bills?tab=${key}`}
            className={`rounded-lg border px-3 ${tab === key ? "border-[#0b5d63] text-[#0b5d63]" : "border-[#e4e6ea]"}`}
          >
            {label}
          </Link>
        ))}
      </div>
      {mailError ? <p className="mt-4 text-slate-600">Could not check for new mail. {mailError}</p> : null}
      {shown.length === 0 ? (
        <p className="mt-6 text-slate-600">
          {tab === "review" ? "No bills need review." : tab === "paid" ? "No paid bills yet." : "No bills to pay."}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-[#e4e6ea] rounded-lg border border-[#e4e6ea]">
          {shown.map((bill) => (
            <li key={bill.id} className="px-3 py-3">
              <Link href={`/bills/${bill.id}`} className="font-medium">
                {bill.biller_name}
              </Link>
              <p className="tabular text-sm text-slate-600">
                {formatMoney(bill.amount_due_cents === null ? null : Number(bill.amount_due_cents), bill.currency)} · {formatDue(bill.due_on)}
              </p>
              <p className="text-sm text-slate-600">{categoryLabel(resolveCategory(bill.category, bill.biller_name))}</p>
              <StatusBadge
                today={today}
                bill={{
                  paymentState: bill.payment_state,
                  needsReview: bill.needs_review,
                  autopay: bill.autopay,
                  dueOn: bill.due_on,
                  dismissedAt: bill.dismissed_at,
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
