import {
  acceptInvite,
  createHousehold,
  inviteMember,
  replaceAddress,
} from "@/server/data/households";
import {
  addBill,
  assignBill,
  confirmReview,
  dismissBill,
  markPaid,
  seedSampleBills,
  setBillCategory,
  undoPaid,
  updateBill,
} from "@/server/data/bills";
import { saveDevConfirmation } from "@/server/data/confirmations";
import { pollHouseholdMail } from "@/server/inbound/poll";
import { disconnectGmail, finishGmailFilterSetup } from "@/server/gmail/setup";
import { getUser } from "@/server/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function see(path: string) {
  return new Response(null, { status: 303, headers: { Location: path } });
}

function text(form: FormData, name: string) {
  return String(form.get(name) ?? "");
}

function safeBack(path: string) {
  if (path.startsWith("/") && !path.startsWith("//") && !path.includes("\\")) return path;
  return "/home";
}

export async function POST(request: Request) {
  let back = "/home";
  try {
    const form = await request.formData();
    back = safeBack(text(form, "back") || "/home");
    const intent = text(form, "intent");
    if (!(await getUser())) return see("/login");
    if (intent === "create-household") {
      await createHousehold({
        name: text(form, "name"),
        timezone: text(form, "timezone") || "America/Halifax",
      });
      return see("/setup");
    }
    if (intent === "invite") {
      const invite = await inviteMember(text(form, "email"));
      return see(
        `/settings?invite=${encodeURIComponent(invite.token)}&invited=${encodeURIComponent(invite.email)}`,
      );
    }
    if (intent === "accept-invite") {
      await acceptInvite(text(form, "token"));
      return see("/home");
    }
    if (intent === "add-bill") {
      const id = await addBill({
        billerName: text(form, "billerName"),
        amount: text(form, "amount"),
        currency: text(form, "currency") || "CAD",
        dueOn: text(form, "dueOn"),
        autopay: form.get("autopay") === "on",
        category: text(form, "category") || undefined,
      });
      return see(`/bills/${id}`);
    }
    if (intent === "update-bill") {
      const id = text(form, "id");
      await updateBill(id, {
        billerName: text(form, "billerName"),
        amount: text(form, "amount"),
        currency: text(form, "currency") || "CAD",
        dueOn: text(form, "dueOn"),
        autopay: form.get("autopay") === "on",
        category: text(form, "category") || undefined,
      });
      return see(`/bills/${id}`);
    }
    if (intent === "set-category") {
      const id = text(form, "id");
      await setBillCategory(id, text(form, "category"));
      return see(`/bills/${id}`);
    }
    if (intent === "mark-paid") {
      const id = text(form, "id");
      await markPaid(id);
      return see(`/bills/${id}?paid=1`);
    }
    if (intent === "undo-paid") {
      const id = text(form, "id");
      await undoPaid(id);
      return see(`/bills/${id}`);
    }
    if (intent === "dismiss") {
      await dismissBill(text(form, "id"));
      return see("/bills");
    }
    if (intent === "confirm-review") {
      const id = text(form, "id");
      try {
        await confirmReview(id);
      } catch {
        return see(`/bills/${id}?fix=1`);
      }
      return see("/review");
    }
    if (intent === "assign") {
      const id = text(form, "id");
      const assignee = text(form, "assigneeId");
      await assignBill(id, assignee || null);
      return see(`/bills/${id}`);
    }
    if (intent === "sample") {
      await seedSampleBills();
      return see("/home");
    }
    if (intent === "replace-address") {
      await replaceAddress();
      await finishGmailFilterSetup();
      return see("/setup");
    }
    if (intent === "check-mail") {
      try {
        const result = await pollHouseholdMail(true);
        await finishGmailFilterSetup();
        const query = new URLSearchParams();
        if (result.bills > 0) query.set("bills", String(result.bills));
        if (result.confirmation) query.set("confirm", "1");
        if (!result.bills && !result.confirmation) query.set("checked", "1");
        return see(`/setup?${query}`);
      } catch (error) {
        console.error(error);
        const detail = error instanceof Error ? error.message.slice(0, 180) : "";
        const query = new URLSearchParams({ failed: "1" });
        if (detail) query.set("mail", detail);
        return see(`/setup?${query}`);
      }
    }
    if (intent === "finish-gmail-setup") {
      await pollHouseholdMail(true);
      await finishGmailFilterSetup();
      return see("/setup");
    }
    if (intent === "disconnect-gmail") {
      await disconnectGmail();
      return see("/setup");
    }
    if (intent === "dev-confirm") {
      await saveDevConfirmation();
      return see("/setup");
    }
    return see(back);
  } catch (error) {
    console.error(error);
    const join = back.includes("?") ? "&" : "?";
    return see(`${back}${join}failed=1`);
  }
}
