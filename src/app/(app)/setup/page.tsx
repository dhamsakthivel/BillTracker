import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyAddress } from "@/components/CopyAddress";
import { mailCheckMessage } from "@/lib/mail-check";
import { pageLoadError } from "@/server/page-error";
import { activeAddress, getMembership } from "@/server/data/households";
import { openConfirmation } from "@/server/data/confirmations";
import { inboundDomain } from "@/server/inbound/parse";
import { mailConfigured, pollHouseholdMail } from "@/server/inbound/poll";
import { gmailConfigured } from "@/server/gmail/oauth";
import { finishGmailFilterSetup, gmailSetup } from "@/server/gmail/setup";
import { liveHost } from "@/server/live";

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{
    failed?: string;
    gmail?: string;
    checked?: string;
    bills?: string;
    confirm?: string;
    mail?: string;
  }>;
}) {
  let membership;
  let localPart;
  let confirmation;
  let gmail: { email: string; status: string; detail: string | null } | null = null;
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
      try {
        await finishGmailFilterSetup();
      } catch (error) {
        console.error(error);
      }
      gmail = await gmailSetup();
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
  const gmailReady = gmailConfigured();
  const owner = membership.role === "owner";
  const automatic = gmailReady && gmail?.status === "filter_ready";
  const needsOwnerForwarding =
    Boolean(gmail) && gmail?.status !== "filter_ready" && gmail?.status !== "error";

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">See your first bill</h1>
      <p className="mt-2 text-slate-600">
        {automatic
          ? "New bill and insurance mail forwards here. The app reads the amount and due date, then places the bill in Needs review."
          : gmailReady
            ? "Connect Gmail and the app creates the bill filter. Personal Gmail still needs you to add this forwarding address once. If Google needs one approval, confirm it here."
            : "Forward one bill email to this address. It will show in Needs review."}
      </p>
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
            <button type="submit" className="rounded-lg border border-[#e4e6ea] px-3">
              Check for new mail
            </button>
          </form>
        ) : (
          <button
            type="button"
            disabled
            className="rounded-lg border border-[#e4e6ea] px-3 text-slate-400"
          >
            Check for new mail
          </button>
        )}
      </div>
      {!ready ? (
        <p className="mt-4 text-slate-600">
          Mail checking starts after the Resend key is added. Google sends the forwarding confirmation to this household address, so Confirm with Google appears here only after mail checking is on.
        </p>
      ) : null}
      {params.checked || params.bills || params.confirm ? (
        <p className="mt-4 text-slate-600">
          {mailCheckMessage({
            bills: Number(params.bills) > 0 ? Number(params.bills) : 0,
            confirmation: params.confirm === "1",
          })}
        </p>
      ) : null}
      {mailError ? <p className="mt-4 text-slate-600">{mailError}</p> : null}
      {params.gmail ? <p className="mt-4 text-slate-600">{params.gmail}</p> : null}
      {automatic || gmailReady ? null : (
        <ol className="mt-6 list-decimal space-y-2 pl-5">
          <li>Copy this address.</li>
          <li>Open one bill email and forward it to this address.</li>
          <li>Return here and open Needs review. The bill will be waiting there.</li>
        </ol>
      )}
      <p className="mt-4">
        <Link href="/review" className="underline">Open Needs review</Link>
      </p>
      {owner ? (
        <section className="mt-8 rounded-lg border border-[#e4e6ea] p-4">
          <h2 className="font-semibold">Connect Gmail</h2>
          {!gmailReady ? (
            <p className="mt-2 text-sm text-slate-600">
              Automatic filter setup starts after the Google connection keys are added. Until then, use the steps below.
            </p>
          ) : !gmail ? (
            <>
              <p className="mt-2 text-sm text-slate-600">
                Allow Gmail settings access. The app then creates the bill filter. Personal Gmail still needs you to add this household address in Gmail settings. If Google needs a final approval, confirm it here.
              </p>
              <a
                className="mt-3 inline-flex items-center rounded-lg bg-[#0b5d63] px-3 text-white"
                href="/api/gmail/connect"
              >
                Connect Gmail
              </a>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-slate-600">Connected as {gmail.email}.</p>
              {gmail.status === "filter_ready" ? (
                <p className="mt-2 text-sm">The bill filter is set. New bill mail forwards to this household.</p>
              ) : null}
              {gmail.status === "needs_forwarding_approval" ? (
                <p className="mt-3 text-sm">
                  Add this household address in Gmail settings. Google emails a confirmation here, not to you. Confirm it here and the app creates the filter.
                </p>
              ) : null}
              {gmail.status === "waiting_for_confirmation" ? (
                <p className="mt-2 text-sm">Gmail is waiting for your final approval of the forwarding address.</p>
              ) : null}
              {gmail.status === "error" ? (
                <p className="mt-2 text-sm text-slate-600">{gmail.detail || "Gmail filter setup failed."}</p>
              ) : null}
              {gmail.detail && gmail.status !== "error" && gmail.status !== "filter_ready" ? (
                <p className="mt-2 text-sm text-slate-600">{gmail.detail}</p>
              ) : null}
              {gmail.status !== "filter_ready" ? (
                <form action="/forms" method="post" className="mt-3">
                  <input type="hidden" name="intent" value="finish-gmail-setup" />
                  <input type="hidden" name="back" value="/setup" />
                  <button className="rounded-lg border border-[#e4e6ea] px-3">Finish Gmail setup</button>
                </form>
              ) : null}
              <form action="/forms" method="post" className="mt-3">
                <input type="hidden" name="intent" value="disconnect-gmail" />
                <input type="hidden" name="back" value="/setup" />
                <button className="rounded-lg border border-[#e4e6ea] px-3">Disconnect Gmail</button>
              </form>
            </>
          )}
        </section>
      ) : null}
      {confirmation && !confirmation.expired ? (
        <div className="mt-6 rounded-lg border border-[#e4e6ea] p-4">
          <p className="font-medium">Gmail asked to forward mail here</p>
          <p className="mt-2 text-sm">Confirm only if this household asked Gmail to forward bill mail to this address.</p>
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
          {gmail && gmail.status !== "filter_ready" ? (
            <p className="mt-3 text-sm text-slate-600">
              After you confirm, return here. The app then creates the bill filter.
            </p>
          ) : null}
        </div>
      ) : confirmation?.expired ? (
        <p className="mt-6 text-slate-600">
          The Gmail confirmation expired. In Gmail, open this forwarding address and choose Resend email. Then return here.
        </p>
      ) : (
        <p className="mt-6 text-slate-600">Waiting for your first email.</p>
      )}
      {gmailReady && !needsOwnerForwarding ? null : (
        <section className="mt-8 rounded-lg border border-[#e4e6ea] p-4">
          <h2 className="font-semibold">
            {needsOwnerForwarding ? "Add this forwarding address in Gmail" : "Forward new bills automatically"}
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            {needsOwnerForwarding
              ? "Gmail requires you to add the address yourself. After it is confirmed, Finish Gmail setup creates the bill filter."
              : "Use this if you are setting the filter yourself."}
          </p>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
            <li>Open Gmail on a computer.</li>
            <li>Go to Settings, See all settings, Forwarding and POP/IMAP, Add a forwarding address.</li>
            <li>Paste this address. Google emails a confirmation here, not to you.</li>
            <li>Return here and open Confirm with Google. Then leave Disable forwarding selected in Gmail.</li>
            {needsOwnerForwarding ? (
              <li>Return here and choose Finish Gmail setup. The app creates the bill filter.</li>
            ) : (
              <li>Create one filter with the bill search and choose Forward it to this address.</li>
            )}
          </ol>
        </section>
      )}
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
