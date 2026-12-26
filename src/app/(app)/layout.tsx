import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { LoadError, loadErrorMessage } from "@/components/LoadError";
import { getMembership } from "@/server/data/households";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let membership;
  try {
    membership = await getMembership();
  } catch (error) {
    return <LoadError message={loadErrorMessage(error)} />;
  }
  if (!membership) redirect("/onboarding");
  return <AppShell householdName={membership.name}>{children}</AppShell>;
}
