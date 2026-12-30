import Link from "next/link";

const links = [
  ["Needs review", "/review"],
  ["Setup", "/setup"],
  ["Statements", "/statements"],
  ["Settings", "/settings"],
] as const;

export default function MorePage() {
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">More</h1>
      <nav className="mt-4 flex flex-col gap-2">
        {links.map(([label, href]) => (
          <Link key={href} href={href} className="rounded-lg border border-[#e4e6ea] px-3 py-2">
            {label}
          </Link>
        ))}
      </nav>
      <form action="/api/auth/logout" method="post" className="mt-6">
        <button className="rounded-lg border border-[#e4e6ea] px-3">Sign out</button>
      </form>
    </div>
  );
}
