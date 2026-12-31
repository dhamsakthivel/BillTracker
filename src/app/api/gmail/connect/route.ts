import { startGmailConnect } from "@/server/gmail/oauth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const url = await startGmailConnect(request);
    return new Response(null, { status: 303, headers: { Location: url } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not start Gmail connection";
    return new Response(null, { status: 303, headers: { Location: `/setup?gmail=${encodeURIComponent(message)}` } });
  }
}
