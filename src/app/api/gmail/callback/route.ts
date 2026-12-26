import { finishGmailConnect } from "@/server/gmail/oauth";
import { finishGmailFilterSetup, saveGmailConnection } from "@/server/gmail/setup";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) {
    return new Response(null, { status: 303, headers: { Location: "/setup?gmail=Gmail%20connection%20was%20cancelled" } });
  }
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  try {
    if (!code || !state) throw new Error("Gmail connection was incomplete");
    const connected = await finishGmailConnect(code, state);
    await saveGmailConnection(connected.email, connected.refreshToken);
    await finishGmailFilterSetup();
    return new Response(null, { status: 303, headers: { Location: "/setup" } });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Gmail connection failed";
    return new Response(null, { status: 303, headers: { Location: `/setup?gmail=${encodeURIComponent(message)}` } });
  }
}
