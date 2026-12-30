import Link from "next/link";
import { redirect } from "next/navigation";
import { pageLoadError } from "@/server/page-error";
import { getMembership, listMembers } from "@/server/data/households";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string; invited?: string; failed?: string }>;
}) {
  let membership;
  let members;
  try {
    membership = await getMembership();
    if (!membership) redirect("/onboarding");
    members = await listMembers();
  } catch (error) {
    return pageLoadError(error);
  }
  const params = await searchParams;
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <h2 className="mt-6 font-semibold">Members</h2>
      <ul className="mt-2 divide-y divide-[#e4e6ea] rounded-lg border border-[#e4e6ea]">
        {members.map((member) => (
          <li key={member.id} className="px-3 py-2">
            {member.email || "Signed in"} · {member.role}
          </li>
        ))}
      </ul>
      {membership.role === "owner" ? (
        <form action="/forms" method="post" className="mt-4 flex flex-col gap-2">
          <input type="hidden" name="intent" value="invite" />
          <input type="hidden" name="back" value="/settings" />
          <label className="flex flex-col gap-1">
            Invite a partner
            <input name="email" type="email" required className="rounded-lg border border-[#e4e6ea] px-3" />
          </label>
          <button className="rounded-lg bg-[#0b5d63] px-4 text-white">Create invite</button>
        </form>
      ) : null}
      {params.invite ? (
        <p className="mt-3 break-all rounded-lg bg-slate-50 px-3 py-2 text-sm">
          Invite for {params.invited}. They open the app with that email, then open this link:
          <Link className="mt-1 block underline" href={`/invite?token=${encodeURIComponent(params.invite)}`}>
            /invite?token={params.invite}
          </Link>
        </p>
      ) : null}
      <form action="/forms" method="post" className="mt-6 flex flex-col gap-2">
        <input type="hidden" name="intent" value="accept-invite" />
        <input type="hidden" name="back" value="/settings" />
        <label className="flex flex-col gap-1">
          Accept an invite token
          <input name="token" className="rounded-lg border border-[#e4e6ea] px-3" />
        </label>
        <button className="rounded-lg border border-[#e4e6ea] px-3">Join household</button>
      </form>
      <form action="/api/auth/logout" method="post" className="mt-6">
        <button className="rounded-lg border border-[#e4e6ea] px-3">Sign out</button>
      </form>
    </div>
  );
}
