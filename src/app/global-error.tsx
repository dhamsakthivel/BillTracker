"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body>
        <main style={{ margin: "4rem auto", maxWidth: "32rem", padding: "0 1.25rem", fontFamily: "system-ui, sans-serif" }}>
          <h1>This page could not load</h1>
          <p>The server hit an error before this page could open. Reload to try again.</p>
          {error.digest ? <p>Error {error.digest}</p> : null}
          <button type="button" onClick={reset}>
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
