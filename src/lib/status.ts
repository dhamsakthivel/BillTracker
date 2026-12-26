import { addDaysIso, daysBetween } from "./dates";

export type BillLabel =
  | "Paid"
  | "Needs review"
  | "Autopay, check it"
  | "Past due, not confirmed"
  | "Due soon"
  | "Upcoming";

export type StatusInput = {
  paymentState: "unconfirmed" | "autopay_expected" | "confirmed" | "matched";
  needsReview: boolean;
  autopay: boolean;
  dueOn: string | null;
  dismissedAt: string | null;
};

export function billLabel(bill: StatusInput, today: string): BillLabel {
  if (bill.paymentState === "confirmed" || bill.paymentState === "matched") return "Paid";
  if (bill.needsReview || !bill.dueOn || bill.dismissedAt) return bill.dismissedAt ? "Upcoming" : "Needs review";
  const daysPast = daysBetween(bill.dueOn, today);
  if (bill.autopay || bill.paymentState === "autopay_expected") {
    if (daysPast > 5) return "Past due, not confirmed";
    return "Autopay, check it";
  }
  if (bill.dueOn < today) return "Past due, not confirmed";
  if (bill.dueOn <= addDaysIso(today, 7)) return "Due soon";
  return "Upcoming";
}

export function labelTone(label: BillLabel): string {
  switch (label) {
    case "Paid":
      return "text-emerald-800 bg-emerald-50 border-emerald-200";
    case "Needs review":
      return "text-violet-800 bg-violet-50 border-violet-200";
    case "Past due, not confirmed":
      return "text-red-800 bg-red-50 border-red-200";
    case "Due soon":
      return "text-amber-900 bg-amber-50 border-amber-200";
    case "Autopay, check it":
      return "text-sky-900 bg-sky-50 border-sky-200";
    default:
      return "text-slate-700 bg-slate-50 border-slate-200";
  }
}
