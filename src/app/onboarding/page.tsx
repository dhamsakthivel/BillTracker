import { redirect } from "next/navigation";
import { LoadError, loadErrorDetail, loadErrorMessage } from "@/components/LoadError";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  let membership;
  let createHouseholdAction: ((formData: FormData) => Promise<void>) | undefined;
  try {
    const { getMembership } = await import("@/server/data/households");
    membership = await getMembership();
    if (!membership) {
      ({ createHouseholdAction } = await import("@/app/actions"));
    }
  } catch (error) {
    console.error(error);
    return <LoadError message={loadErrorMessage(error)} detail={loadErrorDetail(error)} />;
  }
  if (membership) redirect("/home");
  if (!createHouseholdAction) {
    return <LoadError message="The household form could not be loaded. Reload the page." />;
  }

  return (
    <main className="mx-auto max-w-lg px-5 py-10">
      <h1 className="text-2xl font-semibold">Create your household</h1>
      <form action={createHouseholdAction} className="mt-6 flex flex-col gap-3">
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
