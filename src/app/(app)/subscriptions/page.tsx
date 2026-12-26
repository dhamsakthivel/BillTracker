import { redirect } from "next/navigation";
import { formatMoney } from "@/lib/money";
import { pageLoadError } from "@/server/page-error";
import { getMembership } from "@/server/data/households";
import { db } from "@/server/db";

export default async function SubscriptionsPage() {
  let membership;
  let result;
  try {
    membership = await getMembership();
    if (!membership) redirect("/onboarding");
    result = await db().query(
      "select id, name, amount_cents, currency, cadence from public.subscriptions where household_id = $1 order by amount_cents desc",
      [membership.id],
    );
  } catch (error) {
    return pageLoadError(error);
  }
  const rows = result.rows as { id: string; name: string; amount_cents: number; currency: string; cadence: string }[];
  const monthly = rows.reduce((sum, row) => sum + Number(row.amount_cents), 0);
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">Subscriptions</h1>
      <p className="mt-2 text-sm text-slate-500">Monthly total</p>
      <p className="tabular text-3xl">{formatMoney(monthly, "CAD")}</p>
      <ul className="mt-4 divide-y divide-[#e4e6ea] rounded-lg border border-[#e4e6ea]">
        {rows.map((row) => (
          <li key={row.id} className="flex justify-between px-3 py-3">
            <span>{row.name}</span>
            <span className="tabular">{formatMoney(Number(row.amount_cents), row.currency)}</span>
          </li>
        ))}
      </ul>
      {rows.length === 0 ? <p className="mt-4 text-slate-600">No subscriptions yet.</p> : null}
    </div>
  );
}
