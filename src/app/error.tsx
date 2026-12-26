"use client";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <h1 className="text-2xl font-semibold">This page could not load</h1>
      <p className="mt-3 text-slate-600">The server hit an error before this page could open. Reload to try again.</p>
      {error.digest ? <p className="mt-3 text-sm text-slate-500">Error {error.digest}</p> : null}
      <button className="mt-4 rounded-lg bg-[#0b5d63] px-4 text-white" onClick={reset}>
        Reload
      </button>
    </main>
  );
}
