"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { acceptInvite, createHousehold, inviteMember, replaceAddress } from "@/server/data/households";
import {
  addBill,
  assignBill,
  confirmReview,
  dismissBill,
  markPaid,
  seedSampleBills,
  undoPaid,
  updateBill,
} from "@/server/data/bills";
import { saveDevConfirmation } from "@/server/data/confirmations";

export async function createHouseholdAction(formData: FormData) {
  await createHousehold({
    name: String(formData.get("name") ?? ""),
    timezone: String(formData.get("timezone") ?? "America/Halifax"),
  });
  redirect("/setup");
}

export async function inviteAction(formData: FormData) {
  const invite = await inviteMember(String(formData.get("email") ?? ""));
  redirect(`/settings?invite=${encodeURIComponent(invite.token)}&invited=${encodeURIComponent(invite.email)}`);
}

export async function acceptInviteAction(formData: FormData) {
  await acceptInvite(String(formData.get("token") ?? ""));
  redirect("/home");
}

export async function addBillAction(formData: FormData) {
  const id = await addBill({
    billerName: String(formData.get("billerName") ?? ""),
    amount: String(formData.get("amount") ?? ""),
    currency: String(formData.get("currency") ?? "CAD"),
    dueOn: String(formData.get("dueOn") ?? ""),
    autopay: formData.get("autopay") === "on",
  });
  redirect(`/bills/${id}`);
}

export async function updateBillAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  await updateBill(id, {
    billerName: String(formData.get("billerName") ?? ""),
    amount: String(formData.get("amount") ?? ""),
    currency: String(formData.get("currency") ?? "CAD"),
    dueOn: String(formData.get("dueOn") ?? ""),
    autopay: formData.get("autopay") === "on",
  });
  revalidatePath(`/bills/${id}`);
  redirect(`/bills/${id}`);
}

export async function markPaidAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  await markPaid(id);
  revalidatePath("/home");
  revalidatePath("/bills");
  redirect(`/bills/${id}?paid=1`);
}

export async function undoPaidAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  await undoPaid(id);
  revalidatePath("/home");
  redirect(`/bills/${id}`);
}

export async function dismissAction(formData: FormData) {
  await dismissBill(String(formData.get("id") ?? ""));
  redirect("/bills");
}

export async function confirmReviewAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  try {
    await confirmReview(id);
  } catch {
    redirect(`/bills/${id}?fix=1`);
  }
  redirect("/review");
}

export async function assignAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const assignee = String(formData.get("assigneeId") ?? "");
  await assignBill(id, assignee || null);
  revalidatePath(`/bills/${id}`);
}

export async function sampleAction() {
  await seedSampleBills();
  redirect("/home");
}

export async function replaceAddressAction() {
  await replaceAddress();
  redirect("/setup");
}

export async function devConfirmAction() {
  await saveDevConfirmation();
  redirect("/setup");
}
