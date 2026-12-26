import Link from "next/link";
import { formatMoney } from "@/lib/money";
import type { MonthSpend } from "@/lib/spend";

export function MonthSplit({ spend }: { spend: MonthSpend }) {
  return (
    <section id="month-split" className="mt-8">
      <h2 className="font-semibold">Where confirmed bills went</h2>
      <p className="mt-1 text-sm text-slate-600">
        {spend.monthLabel}. A bill is counted here after someone marks it paid.
      </p>
      {spend.currencies.length === 0 ? (
        <p className="mt-3 text-slate-600">No confirmed bill amounts this month.</p>
      ) : (
        <div className="mt-4 grid gap-4">
          {spend.currencies.map((group) => (
            <div key={group.currency} className="rounded-lg border border-[#e4e6ea]">
              <div className="flex items-baseline justify-between gap-3 border-b border-[#e4e6ea] px-3 py-3">
                <p className="text-sm text-slate-600">Confirmed in {group.currency}</p>
                <p className="tabular font-semibold">{formatMoney(group.totalCents, group.currency)}</p>
              </div>
              <ul className="divide-y divide-[#e4e6ea]">
                {group.categories.map((row) => (
                  <li key={row.category} className="px-3 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-medium">{row.label}</p>
                      <p className="tabular text-sm">
                        {formatMoney(row.cents, group.currency)}
                        <span className="text-slate-600"> · {Math.round(row.share * 100)}%</span>
                      </p>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#f0f1f3]">
                      <div
                        className="h-full rounded-full bg-[#0b5d63]"
                        style={{ width: `${Math.max(row.share * 100, 2)}%` }}
                      />
                    </div>
                    <ul className="mt-2 grid gap-1">
                      {row.bills.map((bill) => (
                        <li key={bill.id} className="flex justify-between gap-3 text-sm">
                          <Link href={`/bills/${bill.id}`} className="underline">
                            {bill.billerName}
                          </Link>
                          <span className="tabular text-slate-600">{formatMoney(bill.cents, group.currency)}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {spend.missingAmountCount > 0 ? (
        <p className="mt-3 text-sm text-slate-600">
          {spend.missingAmountCount === 1
            ? "1 confirmed bill has no amount, so it is left out of this split."
            : `${spend.missingAmountCount} confirmed bills have no amount, so they are left out of this split.`}
        </p>
      ) : null}
    </section>
  );
}
