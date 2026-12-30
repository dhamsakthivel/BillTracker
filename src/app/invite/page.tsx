import { redirect } from "next/navigation";
import { getUser } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function InvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  if (!(await getUser())) redirect("/login");
  const { token } = await searchParams;
  return (
    <main className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-2xl font-semibold">Join a household</h1>
      <form action="/forms" method="post" className="mt-6 flex flex-col gap-3">
        <input type="hidden" name="intent" value="accept-invite" />
        <input type="hidden" name="back" value="/invite" />
        <input type="hidden" name="token" value={token ?? ""} />
        <button className="rounded-lg bg-[#0b5d63] px-4 text-white">Accept invite</button>
      </form>
    </main>
  );
}
