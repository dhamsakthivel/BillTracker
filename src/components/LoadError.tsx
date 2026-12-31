export function LoadError({ message, detail }: { message: string; detail?: string }) {
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <h1 className="text-2xl font-semibold">This page could not load</h1>
      <p className="mt-3 text-slate-600">{message}</p>
      {detail ? <p className="mt-3 break-words text-sm text-slate-500">{detail}</p> : null}
    </main>
  );
}

export function loadErrorMessage(error: unknown) {
  const text = error instanceof Error ? error.message : "";
  if (text === "Sign in required") return "The app could not confirm your Grok Build sign-in. Reload the page.";
  if (text === "DATABASE_URL is not set") return "The app database is not connected yet. Reload in a moment.";
  if (text.toLowerCase().includes("too many subrequests")) {
    return "This page checked too much mail in one load. Reload the page.";
  }
  return "The household data could not be loaded. Reload the page.";
}

export function loadErrorDetail(error: unknown) {
  const raw = error instanceof Error ? error.message : "The page failed while loading.";
  return raw
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[address]")
    .replace(/\b(password|secret|token|authorization|key)=\S+/gi, "$1=[hidden]")
    .slice(0, 220);
}
