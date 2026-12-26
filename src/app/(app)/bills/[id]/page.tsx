import { notFound, redirect } from "next/navigation";
import { pageLoadError } from "@/server/page-error";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDue, todayInZone } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { MailText } from "@/components/MailText";
import { getBill } from "@/server/data/bills";
import { CategorySelect } from "@/components/CategorySelect";
import { categoryLabel, resolveCategory } from "@/lib/category";
import { getMembership, listMembers } from "@/server/data/households";

export default async function BillPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  const { id } = await params;
  let membership;
  let bill;
  let members;
  try {
    membership = await getMembership();
    if (!membership) redirect("/onboarding");
    const { pollHouseholdMail } = await import("@/server/inbound/poll");
    try {
      await pollHouseholdMail();
    } catch (error) {
      console.error(error);
    }
    bill = await getBill(id);
    if (!bill) notFound();
    members = await listMembers();
  } catch (error) {
    return pageLoadError(error);
  }
  const today = todayInZone(membership.timezone);
  const query = await searchParams;
  const amount = bill.amount_due_cents === null ? "" : (Number(bill.amount_due_cents) / 100).toFixed(2);
  const category = resolveCategory(bill.category, bill.biller_name);

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">{bill.biller_name}</h1>
      <p className="tabular mt-2 text-3xl">{formatMoney(bill.amount_due_cents === null ? null : Number(bill.amount_due_cents), bill.currency)}</p>
      <p className="mt-1 text-slate-600">{formatDue(bill.due_on)}</p>
      <p className="mt-1 text-sm text-slate-600">{categoryLabel(category)}</p>
      <div className="mt-3">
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
      </div>
      {bill.source_quote ? <MailText text={bill.source_quote} /> : null}
      <p className="mt-3 text-sm text-slate-600">Pay on the biller&apos;s own website.</p>
      {query.paid ? (
        <form action="/forms" method="post" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2">
          <input type="hidden" name="intent" value="undo-paid" />
          <input type="hidden" name="back" value={`/bills/${bill.id}`} />
          <input type="hidden" name="id" value={bill.id} />
          Marked paid. <button className="underline">Undo</button>
        </form>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {bill.payment_state === "confirmed" || bill.payment_state === "matched" || bill.needs_review || bill.amount_due_cents === null || !bill.due_on ? null : (
          <form action="/forms" method="post">
            <input type="hidden" name="intent" value="mark-paid" />
            <input type="hidden" name="back" value={`/bills/${bill.id}`} />
            <input type="hidden" name="id" value={bill.id} />
            <button className="rounded-lg bg-[#0b5d63] px-3 text-white">Mark paid</button>
          </form>
        )}
        <form action="/forms" method="post">
          <input type="hidden" name="intent" value="dismiss" />
          <input type="hidden" name="back" value={`/bills/${bill.id}`} />
          <input type="hidden" name="id" value={bill.id} />
          <button className="rounded-lg border border-[#e4e6ea] px-3">Not a bill</button>
        </form>
      </div>
      <form action="/forms" method="post" className="mt-6 flex flex-col gap-2">
        <input type="hidden" name="intent" value="assign" />
        <input type="hidden" name="back" value={`/bills/${bill.id}`} />
        <input type="hidden" name="id" value={bill.id} />
        <label className="flex flex-col gap-1">
          Owner
          <select name="assigneeId" defaultValue={bill.assignee_id ?? ""} className="rounded-lg border border-[#e4e6ea] px-3">
            <option value="">Everyone</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.email}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-lg border border-[#e4e6ea] px-3">Save owner</button>
      </form>
      <form action="/forms" method="post" className="mt-6 flex flex-col gap-2">
        <input type="hidden" name="intent" value="set-category" />
        <input type="hidden" name="back" value={`/bills/${bill.id}`} />
        <input type="hidden" name="id" value={bill.id} />
        <label className="flex flex-col gap-1">
          Category
          <CategorySelect value={category} />
        </label>
        <p className="text-sm text-slate-600">Set from the biller name. Change it if this bill belongs somewhere else.</p>
        <button className="rounded-lg border border-[#e4e6ea] px-3">Save category</button>
      </form>
      <form action="/forms" method="post" className="mt-6 flex flex-col gap-3">
        <input type="hidden" name="intent" value="update-bill" />
        <input type="hidden" name="back" value={`/bills/${bill.id}`} />
        <input type="hidden" name="id" value={bill.id} />
        <h2 className="font-semibold">Edit</h2>
        <label className="flex flex-col gap-1">
          Biller
          <input name="billerName" defaultValue={bill.biller_name} className="rounded-lg border border-[#e4e6ea] px-3" />
        </label>
        <label className="flex flex-col gap-1">
          Amount
          <input name="amount" defaultValue={amount} className="rounded-lg border border-[#e4e6ea] px-3" />
        </label>
        <label className="flex flex-col gap-1">
          Currency
          <input name="currency" defaultValue={bill.currency} className="rounded-lg border border-[#e4e6ea] px-3" />
        </label>
        <label className="flex flex-col gap-1">
          Due date
          <input name="dueOn" type="date" defaultValue={bill.due_on ?? ""} className="rounded-lg border border-[#e4e6ea] px-3" />
        </label>
        <label className="flex flex-col gap-1">
          Category
          <CategorySelect value={category} />
        </label>
        <label className="flex items-center gap-2">
          <input name="autopay" type="checkbox" defaultChecked={bill.autopay} className="min-h-0" />
          On autopay
        </label>
        <button className="rounded-lg border border-[#e4e6ea] px-3">Save changes</button>
      </form>
    </div>
  );
}
