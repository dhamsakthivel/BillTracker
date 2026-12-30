import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { LoadError, loadErrorDetail, loadErrorMessage } from "@/components/LoadError";
import { getUser } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await getUser())) redirect("/login");
  let membership;
  try {
    const { getMembership } = await import("@/server/data/households");
    membership = await getMembership();
  } catch (error) {
    console.error(error);
    return <LoadError message={loadErrorMessage(error)} detail={loadErrorDetail(error)} />;
  }
  if (!membership) redirect("/onboarding");
  return <AppShell householdName={membership.name}>{children}</AppShell>;
}
