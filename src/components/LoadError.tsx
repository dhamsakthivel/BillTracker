export function LoadError({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <h1 className="text-2xl font-semibold">This page could not load</h1>
      <p className="mt-3 text-slate-600">{message}</p>
    </main>
  );
}

export function loadErrorMessage(error: unknown) {
  const text = error instanceof Error ? error.message : "";
  if (text === "Sign in required") return "The app could not confirm your Grok Build sign-in. Reload the page.";
  if (text === "DATABASE_URL is not set") return "The app database is not connected yet. Reload in a moment.";
  return "The household data could not be loaded. Reload the page.";
}
