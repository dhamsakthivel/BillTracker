import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyAddress } from "@/components/CopyAddress";
import { OpenGmailForwarding } from "@/components/OpenGmailForwarding";
import { SetupWatcher } from "@/components/SetupWatcher";
import { pageLoadError } from "@/server/page-error";
import { activeAddress, getMembership } from "@/server/data/households";
import { closeOpenConfirmations, openConfirmation } from "@/server/data/confirmations";
import { inboundDomain } from "@/server/inbound/parse";
import { mailConfigured, pollHouseholdMail } from "@/server/inbound/poll";
import { confirmGoogleForwarding } from "@/server/gmail/confirm";
import { gmailConfigured } from "@/server/gmail/oauth";
import { finishGmailFilterSetup, gmailSetup } from "@/server/gmail/setup";
import { liveHost } from "@/server/live";

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{
    failed?: string;
    gmail?: string;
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
        await pollHouseholdMail(true);
      } catch (error) {
        console.error(error);
        const detail = error instanceof Error ? error.message : "";
        mailError = detail ? `Could not check for new mail. ${detail}` : "Could not check for new mail";
      }
      try {
        confirmation = await openConfirmation();
        if (confirmation && !confirmation.expired) {
          try {
            if (await confirmGoogleForwarding(confirmation.confirm_url)) {
              await closeOpenConfirmations(membership.id);
              confirmation = await openConfirmation();
            }
          } catch (error) {
            console.error(error);
          }
        }
        try {
          await finishGmailFilterSetup();
        } catch (error) {
          console.error(error);
        }
        gmail = await gmailSetup();
      } catch (error) {
        console.error(error);
        if (!mailError) {
          const detail = error instanceof Error ? error.message : "";
          mailError = detail ? `Could not finish Gmail setup. ${detail}` : "Could not finish Gmail setup.";
        }
      }
    } else {
      confirmation = await openConfirmation();
    }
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
  const waiting = Boolean(owner && gmail && gmail.status !== "filter_ready" && gmail.status !== "error");
  const needsAddress = gmail?.status === "needs_forwarding_approval";

  return (
    <div className="mx-auto max-w-lg">
      <SetupWatcher active={waiting} />
      <h1 className="text-2xl font-semibold">See your first bill</h1>
      <p className="mt-2 text-slate-600">
        {automatic
          ? "Bill mail forwards here. New bills wait in Needs review."
          : gmailReady
            ? "Connect Gmail. After that, the app sets up bill forwarding."
            : "Forward one bill email to this address. It will show in Needs review."}
      </p>
      {params.gmail ? <p className="mt-4 text-slate-600">{params.gmail}</p> : null}
      {mailError ? <p className="mt-4 text-slate-600">{mailError}</p> : null}

      {owner && gmailReady && !gmail ? (
        <a
          className="mt-6 inline-flex items-center rounded-lg bg-[#0b5d63] px-4 text-white"
          href="/api/gmail/connect"
        >
          Connect Gmail
        </a>
      ) : null}

      {owner && gmail && !automatic ? (
        <section className="mt-6 rounded-lg border border-[#e4e6ea] p-4">
          <p className="text-sm text-slate-600">Connected as {gmail.email}.</p>
          {needsAddress ? (
            <>
              <p className="mt-3">Add this address in Gmail. The app finishes the rest.</p>
              <p className="mt-3 break-all font-medium">{address}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <OpenGmailForwarding address={address} />
                <CopyAddress address={address} />
              </div>
              <p className="mt-3 text-sm text-slate-600">
                In Gmail, choose Add a forwarding address, paste this address, and approve. Leave Forward a copy of incoming mail off. Leave this page open.
              </p>
            </>
          ) : null}
          {gmail.status === "waiting_for_confirmation" ? (
            <p className="mt-3">Waiting for Gmail to confirm the forwarding address.</p>
          ) : null}
          {gmail.status === "error" ? (
            <>
              <p className="mt-3 text-slate-600">{gmail.detail || "Gmail setup failed. Connect Gmail again."}</p>
              <p className="mt-3 break-all font-medium">{address}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <OpenGmailForwarding address={address} />
                <CopyAddress address={address} />
              </div>
            </>
          ) : null}
          <form action="/forms" method="post" className="mt-4">
            <input type="hidden" name="intent" value="disconnect-gmail" />
            <input type="hidden" name="back" value="/setup" />
            <button className="rounded-lg border border-[#e4e6ea] px-3">Disconnect Gmail</button>
          </form>
        </section>
      ) : null}

      {automatic ? (
        <p className="mt-6">
          <Link href="/review" className="underline">Open Needs review</Link>
        </p>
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

      {!gmailReady ? (
        <>
          <p className="mt-4 break-all rounded-lg border border-[#e4e6ea] px-3 py-3 font-medium">{address}</p>
          <div className="mt-3">
            <CopyAddress address={address} />
          </div>
          <ol className="mt-6 list-decimal space-y-2 pl-5">
            <li>Copy this address.</li>
            <li>Open one bill email and forward it to this address.</li>
            <li>Return here and open Needs review.</li>
          </ol>
        </>
      ) : null}

      {!ready && gmailReady && !automatic ? (
        <p className="mt-6 text-sm text-slate-600">
          The app is waiting for mail checking to be turned on before it can finish Gmail confirmation.
        </p>
      ) : null}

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
