import { clearSessionCookie, cookieValue, deleteSession, SESSION_COOKIE } from "@/server/accounts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const token = cookieValue(request.headers.get("cookie"), SESSION_COOKIE);
  await deleteSession(token);
  const secure = new URL(request.url).protocol === "https:";
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/login",
      "Set-Cookie": clearSessionCookie(secure),
    },
  });
}
