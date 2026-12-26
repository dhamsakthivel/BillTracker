import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getUser } from "@/server/auth";
import { getMembership } from "@/server/data/households";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect("/sign-in");
  const membership = await getMembership();
  if (!membership) redirect("/onboarding");
  return <AppShell householdName={membership.name}>{children}</AppShell>;
}
