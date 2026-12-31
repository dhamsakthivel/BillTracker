import { createSession, ensureLocalAccount, sessionCookie } from "@/server/accounts";
import { liveHost } from "@/server/live";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (liveHost()) return new Response("Not found", { status: 404 });
  await ensureLocalAccount("user:dev", "dev@example.com");
  const token = await createSession("user:dev");
  const secure = new URL(request.url).protocol === "https:";
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/home",
      "Set-Cookie": sessionCookie(token, secure),
    },
  });
}
