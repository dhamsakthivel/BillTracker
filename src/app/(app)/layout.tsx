import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getMembership } from "@/server/data/households";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const membership = await getMembership();
  if (!membership) redirect("/onboarding");
  return <AppShell householdName={membership.name}>{children}</AppShell>;
}
