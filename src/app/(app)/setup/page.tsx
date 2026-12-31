import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyAddress } from "@/components/CopyAddress";
import { OpenGmailForwarding } from "@/components/OpenGmailForwarding";
import { todayInZone } from "@/lib/dates";
import { mailboxFilterQuery, pastMailSearch, validMailDate } from "@/lib/mailbox-filter";
import { pageLoadError } from "@/server/page-error";
import { activeAddress, getMembership } from "@/server/data/households";
import { openConfirmation } from "@/server/data/confirmations";
import { inboundDomain } from "@/server/inbound/parse";
import { mailConfigured, pollHouseholdMail } from "@/server/inbound/poll";
import { liveHost } from "@/server/live";

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{
    failed?: string;
    mail?: string;
    from?: string;
    checked?: string;
    bills?: string;
    confirm?: string;
    mailoff?: string;
  }>;
}) {
  let membership;
  let localPart;
  let confirmation;
  let mailError = "";
  try {
    membership = await getMembership();
    if (!membership) redirect("/onboarding");
    localPart = await activeAddress();
    if (membership.role === "owner") {
      try {
        await pollHouseholdMail(true);
      } catch (error) {
        console.error(error);
        const detail = error instanceof Error ? error.message : "";
        mailError = detail ? `Could not check for new mail. ${detail}` : "Could not check for new mail";
      }
    }
    confirmation = await openConfirmation();
  } catch (error) {
    return pageLoadError(error);
  }
  const params = await searchParams;
  if (params.failed && !mailError) {
    const detail = (params.mail ?? "").trim().slice(0, 180);
    mailError = detail ? `Could not check for new mail. ${detail}` : "Could not check for new mail";
  }
  const address = localPart ? `${localPart}@${inboundDomain()}` : "";
  const ready = mailConfigured();
  const owner = membership.role === "owner";
  const today = todayInZone(membership.timezone);
  const fromDate = (params.from ?? "").trim();
  const pastSearch = validMailDate(fromDate, today) ? pastMailSearch(fromDate) : "";
  const filterQuery = mailboxFilterQuery();
  const billCount = Number(params.bills ?? "");

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">Send bill mail here</h1>
      <p className="mt-2 text-slate-600">
        Bills arrive from email forwarded to this address. Create a filter in your mailbox, then forward older bill mail once.
      </p>
      {mailError ? <p className="mt-4 text-slate-600">{mailError}</p> : null}
      {params.checked ? <p className="mt-4 text-slate-600">No new bill mail yet.</p> : null}
      {params.mailoff ? (
        <p className="mt-4 text-slate-600">Mail checking is not turned on yet, so forwarded bills cannot arrive.</p>
      ) : null}
      {billCount > 0 ? (
        <p className="mt-4 text-slate-600">
          {billCount === 1 ? "1 bill arrived and is waiting in Needs review." : `${billCount} bills arrived and are waiting in Needs review.`}
        </p>
      ) : null}
      {params.confirm ? <p className="mt-4 text-slate-600">Google sent a forwarding confirmation. Approve it below.</p> : null}

      <p className="mt-4 break-all rounded-lg border border-[#e4e6ea] px-3 py-3 font-medium">{address}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <CopyAddress address={address} />
        {owner ? <OpenGmailForwarding address={address} /> : null}
      </div>

      <ol className="mt-6 list-decimal space-y-3 pl-5">
        <li>In the mailbox, add this address as a forwarding address and approve Google&apos;s message. Leave forwarding of all incoming mail off.</li>
        <li>Create a filter that forwards only bill mail to this address. Use the search below.</li>
        <li>Choose a start date and do one run: find older bill mail from that date and send it to this address.</li>
      </ol>

      <section className="mt-6 rounded-lg border border-[#e4e6ea] p-4">
        <h2 className="font-semibold">Mailbox filter</h2>
        <p className="mt-2 text-sm text-slate-600">
          In Gmail, open Filters and Blocked Addresses, create a filter with this search, and choose Forward it to the household address.
        </p>
        <p className="mt-3 break-all text-sm">{filterQuery}</p>
        <div className="mt-3">
          <CopyAddress address={filterQuery} label="Copy filter search" />
        </div>
      </section>

      {owner ? (
        <section className="mt-6 rounded-lg border border-[#e4e6ea] p-4">
          <h2 className="font-semibold">One run for older mail</h2>
          <p className="mt-2 text-sm text-slate-600">
            Pick the first date to include. Then search the mailbox from that date and forward those bill emails to the household address.
          </p>
          <form method="get" className="mt-4 flex flex-col gap-2">
            <label className="flex flex-col gap-1">
              Start date
              <input
                name="from"
                type="date"
                required
                defaultValue={pastSearch ? fromDate : ""}
                max={today}
                className="rounded-lg border border-[#e4e6ea] px-3"
              />
            </label>
            <button className="rounded-lg bg-[#0b5d63] px-3 text-white">Show the mail to send</button>
          </form>
          {fromDate && !pastSearch ? (
            <p className="mt-3 text-slate-600">Choose a start date that is today or earlier.</p>
          ) : null}
          {pastSearch ? (
            <>
              <p className="mt-4 text-sm text-slate-600">
                In the mailbox, run this search, open each bill email, and forward it to {address}.
              </p>
              <p className="mt-3 break-all text-sm">{pastSearch}</p>
              <div className="mt-3">
                <CopyAddress address={pastSearch} label="Copy past-mail search" />
              </div>
            </>
          ) : null}
        </section>
      ) : null}

      {confirmation && !confirmation.expired ? (
        <div className="mt-6 rounded-lg border border-[#e4e6ea] p-4">
          <p className="font-medium">Gmail asked to forward mail here</p>
          <a
            className="mt-3 inline-flex items-center rounded-lg bg-[#0b5d63] px-3 text-white"
            href={confirmation.confirm_url}
            rel="noreferrer"
          >
            Confirm with Google
          </a>
        </div>
      ) : null}

      {owner ? (
        <form action="/forms" method="post" className="mt-6">
          <input type="hidden" name="intent" value="check-mail" />
          <input type="hidden" name="back" value="/setup" />
          {pastSearch ? <input type="hidden" name="from" value={fromDate} /> : null}
          <button className="rounded-lg border border-[#e4e6ea] px-3">Check for mail</button>
        </form>
      ) : null}

      {!ready && !params.mailoff ? (
        <p className="mt-6 text-sm text-slate-600">
          Mail checking is not turned on yet, so forwarded bills cannot arrive.
        </p>
      ) : null}

      <p className="mt-6">
        <Link href="/review" className="underline">Open Needs review</Link>
      </p>

      {!liveHost() ? (
        <form action="/forms" method="post" className="mt-4">
          <input type="hidden" name="intent" value="dev-confirm" />
          <input type="hidden" name="back" value="/setup" />
          <button className="rounded-lg border border-[#e4e6ea] px-3">Show a sample confirmation</button>
        </form>
      ) : null}
    </div>
  );
}
