import { redirect } from "next/navigation";
import { CopyAddress } from "@/components/CopyAddress";
import { pageLoadError } from "@/server/page-error";
import { activeAddress, getMembership } from "@/server/data/households";
import { openConfirmation } from "@/server/data/confirmations";

export default async function SetupPage() {
  let membership;
  let localPart;
  let confirmation;
  try {
    membership = await getMembership();
    if (!membership) redirect("/onboarding");
    localPart = await activeAddress();
    confirmation = await openConfirmation();
  } catch (error) {
    return pageLoadError(error);
  }
  const domain = process.env.INBOUND_DOMAIN ?? "in.yourapp.com";
  const address = localPart ? `${localPart}@${domain}` : "";

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">Setup</h1>
      <p className="mt-2 text-slate-600">Forward bill emails to this private address. The app sees only what you send here.</p>
      <p className="mt-4 break-all rounded-lg border border-[#e4e6ea] px-3 py-3 font-medium">{address}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <CopyAddress address={address} />
        <form action="/forms" method="post">
          <input type="hidden" name="intent" value="replace-address" />
          <input type="hidden" name="back" value="/setup" />
          <button className="rounded-lg border border-[#e4e6ea] px-3">Replace address</button>
        </form>
      </div>
      <ol className="mt-6 list-decimal space-y-2 pl-5">
        <li>Open Gmail on a computer.</li>
        <li>Go to Settings, See all settings, Forwarding and POP/IMAP, Add a forwarding address.</li>
        <li>Paste this address. Google emails a confirmation here, not to you.</li>
        <li>Leave Disable forwarding selected.</li>
        <li>Create a filter for each biller and choose Forward it.</li>
        <li>Older bills: forward them by hand. They will wait in Needs review.</li>
      </ol>
      {confirmation ? (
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
      ) : (
        <p className="mt-6 text-slate-600">Waiting for your first email.</p>
      )}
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
