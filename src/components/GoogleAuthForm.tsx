import Link from "next/link";

export function GoogleAuthForm({
  title,
  detail,
  intent,
  error,
  googleReady,
  localSignIn,
  otherHref,
  otherLabel,
}: {
  title: string;
  detail: string;
  intent: "login" | "signup";
  error?: string;
  googleReady: boolean;
  localSignIn: boolean;
  otherHref: string;
  otherLabel: string;
}) {
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-slate-600">{detail}</p>
      {error ? <p className="mt-4 text-slate-600">{error}</p> : null}
      {googleReady ? (
        <a
          className="mt-6 inline-flex items-center rounded-lg bg-[#0b5d63] px-4 text-white"
          href={`/api/auth/google?intent=${intent}`}
        >
          Continue with Google
        </a>
      ) : (
        <p className="mt-6 text-slate-600">
          Google sign-in starts after the Google client ID, client secret, and login redirect address are added.
        </p>
      )}
      {localSignIn ? (
        <form action="/api/auth/local" method="post" className="mt-4">
          <button className="rounded-lg border border-[#e4e6ea] px-3">Continue on this computer</button>
        </form>
      ) : null}
      <p className="mt-6">
        <Link href={otherHref} className="inline-flex items-center underline">
          {otherLabel}
        </Link>
      </p>
    </main>
  );
}
