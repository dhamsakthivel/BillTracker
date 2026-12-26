import { after } from "next/server";
import { Resend } from "resend";
import { processReceivedEmail, type ReceivedMail } from "@/server/inbound/process";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET?.trim() ?? "";
  if (!apiKey || !webhookSecret) return new Response("mail is not configured", { status: 503 });

  const raw = await request.text();
  const resend = new Resend(apiKey);
  let event: { type?: string; data?: { email_id?: string } };
  try {
    event = resend.webhooks.verify({
      payload: raw,
      headers: {
        id: request.headers.get("svix-id") ?? "",
        timestamp: request.headers.get("svix-timestamp") ?? "",
        signature: request.headers.get("svix-signature") ?? "",
      },
      webhookSecret,
    }) as { type?: string; data?: { email_id?: string } };
  } catch {
    return new Response("bad signature", { status: 401 });
  }
  if (event.type !== "email.received" || !event.data?.email_id) return new Response("ignored");

  const emailId = event.data.email_id;
  const svixId = request.headers.get("svix-id") ?? undefined;
  after(async () => {
    const full = await resend.emails.receiving.get(emailId);
    if (full.data) await processReceivedEmail(full.data as ReceivedMail, svixId);
  });
  return new Response("ok");
}
