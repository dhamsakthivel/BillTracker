import { redirect } from "next/navigation";
import { pageLoadError } from "@/server/page-error";
import { MailText } from "@/components/MailText";
import { listBills } from "@/server/data/bills";
import { getMembership } from "@/server/data/households";
import Link from "next/link";
import { categoryLabel, resolveCategory } from "@/lib/category";

export default async function ReviewPage() {
  let bills;
  let mailError = "";
  let gmailReady = false;
  try {
    const membership = await getMembership();
    if (!membership) redirect("/onboarding");
    const { gmailConfigured } = await import("@/server/gmail/oauth");
    gmailReady = gmailConfigured();
    const { pollHouseholdMail } = await import("@/server/inbound/poll");
    try {
      await pollHouseholdMail();
    } catch (error) {
      console.error(error);
      mailError = error instanceof Error ? error.message : "Could not check for new mail";
    }
    bills = (await listBills()).filter((bill) => bill.needs_review);
  } catch (error) {
    return pageLoadError(error);
  }
  const bill = bills[0];
  if (!bill) {
    return (
      <div>
        {mailError ? <p className="mb-3 text-slate-600">Could not check for new mail. {mailError}</p> : null}
        <p>
          {gmailReady
            ? "No bills need review. Connect Gmail on Setup, then return here when a bill arrives."
            : "No bills need review. Forward one bill to the address on Setup, then return here."}
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">Needs review</h1>
      {mailError ? <p className="mt-2 text-slate-600">Could not check for new mail. {mailError}</p> : null}
      <p className="mt-2 text-sm text-slate-600">
        {bill.review_reason ?? "We couldn't confirm who sent this. Check it before you pay."}
      </p>
      <MailText text={bill.source_quote ?? bill.review_reason ?? "No quote was saved."} />
      <dl className="mt-4 grid gap-2">
        <div>
          <dt className="text-sm text-slate-500">Biller</dt>
          <dd>{bill.biller_name}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-500">Amount</dt>
          <dd>{bill.amount_due_cents === null ? "Amount needed" : (Number(bill.amount_due_cents) / 100).toFixed(2)}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-500">Due</dt>
          <dd>{bill.due_on ?? "Date needed"}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-500">Category</dt>
          <dd>{categoryLabel(resolveCategory(bill.category, bill.biller_name))}</dd>
        </div>
      </dl>
      {bill.amount_due_cents === null || !bill.due_on ? (
        <p className="mt-4 text-sm">Add the amount and due date before confirming.</p>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-2">
        {bill.amount_due_cents !== null && bill.due_on ? (
          <form action="/forms" method="post">
            <input type="hidden" name="intent" value="confirm-review" />
            <input type="hidden" name="back" value="/review" />
            <input type="hidden" name="id" value={bill.id} />
            <button className="rounded-lg bg-[#0b5d63] px-3 text-white">Looks right</button>
          </form>
        ) : null}
        <Link href={`/bills/${bill.id}`} className="inline-flex items-center rounded-lg border border-[#e4e6ea] px-3">
          Fix
        </Link>
        <form action="/forms" method="post">
          <input type="hidden" name="intent" value="dismiss" />
          <input type="hidden" name="back" value="/review" />
          <input type="hidden" name="id" value={bill.id} />
          <button className="rounded-lg border border-[#e4e6ea] px-3">Not a bill</button>
        </form>
      </div>
    </div>
  );
}
