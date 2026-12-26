import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyAddress } from "@/components/CopyAddress";
import { pageLoadError } from "@/server/page-error";
import { activeAddress, getMembership } from "@/server/data/households";
import { openConfirmation } from "@/server/data/confirmations";
import { inboundDomain } from "@/server/inbound/parse";
import { mailConfigured, pollHouseholdMail } from "@/server/inbound/poll";

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{ failed?: string }>;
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
        await pollHouseholdMail();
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
  if (params.failed && !mailError) mailError = "Could not check for new mail";
  const address = localPart ? `${localPart}@${inboundDomain()}` : "";
  const ready = mailConfigured();

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">See your first bill</h1>
      <p className="mt-2 text-slate-600">Forward one bill email to this address. It will show in Needs review.</p>
      <p className="mt-4 break-all rounded-lg border border-[#e4e6ea] px-3 py-3 font-medium">{address}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <CopyAddress address={address} />
        <form action="/forms" method="post">
          <input type="hidden" name="intent" value="replace-address" />
          <input type="hidden" name="back" value="/setup" />
          <button className="rounded-lg border border-[#e4e6ea] px-3">Replace address</button>
        </form>
        {ready ? (
          <form action="/forms" method="post">
            <input type="hidden" name="intent" value="check-mail" />
            <input type="hidden" name="back" value="/setup" />
            <button className="rounded-lg border border-[#e4e6ea] px-3">Check for new mail</button>
          </form>
        ) : null}
      </div>
      {!ready ? (
        <p className="mt-4 text-slate-600">Mail checking starts after the Resend key is added.</p>
      ) : null}
      {mailError ? <p className="mt-4 text-slate-600">{mailError}</p> : null}
      <ol className="mt-6 list-decimal space-y-2 pl-5">
        <li>Copy this address.</li>
        <li>Open one bill email and forward it to this address.</li>
        <li>Return here and open Needs review. The bill will be waiting there.</li>
      </ol>
      <p className="mt-4">
        <Link href="/review" className="underline">Open Needs review</Link>
      </p>
      {confirmation && !confirmation.expired ? (
        <div className="mt-6 rounded-lg border border-[#e4e6ea] p-4">
          <p className="font-medium">Gmail asked to forward mail here</p>
          <p className="mt-2 text-sm">Only confirm if you just added this address in your own Gmail.</p>
          <a
            className="mt-3 inline-flex items-center rounded-lg bg-[#0b5d63] px-3 text-white"
            href={confirmation.confirm_url}
            rel="noreferrer"
          >
            Confirm with Google
          </a>
          {confirmation.confirmation_code ? (
            <p className="mt-3 text-sm">Or enter this code in Gmail: {confirmation.confirmation_code}</p>
          ) : null}
        </div>
      ) : confirmation?.expired ? (
        <p className="mt-6 text-slate-600">
          The Gmail confirmation expired. In Gmail, open this forwarding address and choose Resend email. Then return here.
        </p>
      ) : (
        <p className="mt-6 text-slate-600">Waiting for your first email.</p>
      )}
      <section className="mt-8 rounded-lg border border-[#e4e6ea] p-4">
        <h2 className="font-semibold">Forward new bills automatically</h2>
        <p className="mt-2 text-sm text-slate-600">Do this after the first bill is visible. It is optional.</p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
          <li>Open Gmail on a computer.</li>
          <li>Go to Settings, See all settings, Forwarding and POP/IMAP, Add a forwarding address.</li>
          <li>Paste this address. Google emails a confirmation here, not to you.</li>
          <li>Return here and open Confirm with Google. Then leave Disable forwarding selected in Gmail.</li>
          <li>Create a filter for each biller and choose Forward it.</li>
        </ol>
      </section>
      {(process.env.CURSOR_APP_ID?.trim() ?? "") === "" ? (
        <form action="/forms" method="post" className="mt-4">
          <input type="hidden" name="intent" value="dev-confirm" />
          <input type="hidden" name="back" value="/setup" />
          <button className="rounded-lg border border-[#e4e6ea] px-3">Show a sample confirmation</button>
        </form>
      ) : null}
    </div>
  );
}
