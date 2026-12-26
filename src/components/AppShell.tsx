import Link from "next/link";
import { signOutAction } from "@/app/actions";

const links = [
  ["Home", "/home"],
  ["Bills", "/bills"],
  ["Add", "/bills/new"],
  ["Subscriptions", "/subscriptions"],
  ["More", "/more"],
] as const;

export function AppShell({
  householdName,
  children,
}: {
  householdName: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen md:grid md:grid-cols-[220px_1fr]">
      <aside className="hidden border-r border-[#e4e6ea] p-5 md:block">
        <p className="text-sm text-slate-500">Household</p>
        <p className="mb-6 font-semibold">{householdName}</p>
        <nav className="flex flex-col gap-1">
          {links.map(([label, href]) => (
            <Link key={href} href={href} className="rounded-lg px-3 py-2 hover:bg-slate-50">
              {label}
            </Link>
          ))}
          <Link href="/setup" className="rounded-lg px-3 py-2 hover:bg-slate-50">
            Setup
          </Link>
          <Link href="/review" className="rounded-lg px-3 py-2 hover:bg-slate-50">
            Needs review
          </Link>
          <Link href="/statements" className="rounded-lg px-3 py-2 hover:bg-slate-50">
            Statements
          </Link>
        </nav>
        <form action={signOutAction} className="mt-8">
          <button className="text-sm text-slate-600">Sign out</button>
        </form>
      </aside>
      <main className="px-4 pb-24 pt-5 md:px-8 md:pb-8">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 grid grid-cols-5 border-t border-[#e4e6ea] bg-white md:hidden">
        {links.map(([label, href]) => (
          <Link key={href} href={href} className="flex items-center justify-center text-sm">
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
