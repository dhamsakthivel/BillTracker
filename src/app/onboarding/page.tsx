import { redirect } from "next/navigation";
import { LoadError, loadErrorDetail, loadErrorMessage } from "@/components/LoadError";
import { getUser } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ failed?: string }>;
}) {
  if (!(await getUser())) redirect("/login");
  let membership;
  try {
    const { getMembership } = await import("@/server/data/households");
    membership = await getMembership();
  } catch (error) {
    console.error(error);
    return <LoadError message={loadErrorMessage(error)} detail={loadErrorDetail(error)} />;
  }
  if (membership) redirect("/home");
  const params = await searchParams;

  return (
    <main className="mx-auto max-w-lg px-5 py-10">
      <h1 className="text-2xl font-semibold">Create your household</h1>
      <p className="mt-2 text-slate-600">Next, create a mailbox filter that sends bill mail to this household.</p>
      {params.failed ? <p className="mt-3 text-slate-600">The household could not be created. Try again.</p> : null}
      <form action="/forms" method="post" className="mt-6 flex flex-col gap-3">
        <input type="hidden" name="intent" value="create-household" />
        <input type="hidden" name="back" value="/onboarding" />
        <label className="flex flex-col gap-1">
          Household name
          <input name="name" required className="rounded-lg border border-[#e4e6ea] px-3" />
        </label>
        <label className="flex flex-col gap-1">
          Timezone
          <select name="timezone" defaultValue="America/Halifax" className="rounded-lg border border-[#e4e6ea] px-3">
            <option>America/Halifax</option>
            <option>America/Toronto</option>
            <option>America/Vancouver</option>
          </select>
        </label>
        <button className="rounded-lg bg-[#0b5d63] px-4 text-white">Create household</button>
      </form>
    </main>
  );
}
