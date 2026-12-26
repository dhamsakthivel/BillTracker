import { sendCodeAction, verifyCodeAction } from "@/app/actions";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; sent?: string; dev?: string; error?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5">
      <h1 className="text-3xl font-semibold">Bill Tracker</h1>
      <p className="mt-2 text-slate-600">See what the household still needs to pay.</p>
      {!params.sent ? (
        <form action={sendCodeAction} className="mt-8 flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            Email
            <input name="email" type="email" required className="rounded-lg border border-[#e4e6ea] px-3" />
          </label>
          <button className="rounded-lg bg-[#0b5d63] px-4 text-white">Email me a code</button>
        </form>
      ) : (
        <form action={verifyCodeAction} className="mt-8 flex flex-col gap-3">
          <input type="hidden" name="email" value={params.email} />
          <label className="flex flex-col gap-1">
            Sign-in code
            <input name="code" inputMode="numeric" required className="rounded-lg border border-[#e4e6ea] px-3" />
          </label>
          {params.dev ? (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm">Development code: {params.dev}</p>
          ) : null}
          {params.error ? <p className="text-sm text-red-700">That code did not work. Try again.</p> : null}
          <button className="rounded-lg bg-[#0b5d63] px-4 text-white">Sign in</button>
        </form>
      )}
    </main>
  );
}
