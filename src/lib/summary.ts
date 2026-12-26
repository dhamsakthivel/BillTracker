import { todayInZone } from "./dates";
import { billLabel, type StatusInput } from "./status";

export type SummaryBill = StatusInput & {
  amountDueCents: number | null;
  currency: string;
  confirmedAt: string | null;
};

export type MonthSummary = {
  monthLabel: string;
  stillToConfirm: { currency: string; cents: number }[];
  stillToConfirmCount: number;
  confirmedThisMonth: { currency: string; cents: number }[];
  confirmedCount: number;
  reviewCount: number;
  pastDueCount: number;
  dueThisWeekCount: number;
};

export function monthLabel(today: string) {
  const [year, month] = today.split("-").map(Number);
  return new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

export function nextMonthStart(today: string) {
  const [year, month] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}

export function confirmedDay(confirmedAt: string | null, timeZone: string) {
  if (!confirmedAt) return null;
  const instant = new Date(confirmedAt);
  if (Number.isNaN(instant.getTime())) return null;
  return todayInZone(timeZone, instant);
}

function addTotals(rows: { amountDueCents: number | null; currency: string }[]) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (row.amountDueCents === null) continue;
    totals.set(row.currency, (totals.get(row.currency) ?? 0) + row.amountDueCents);
  }
  return [...totals.entries()].map(([currency, cents]) => ({ currency, cents }));
}

export function summarizeMonth(bills: SummaryBill[], today: string, timeZone: string): MonthSummary {
  const month = today.slice(0, 7);
  const monthEnd = nextMonthStart(today);
  const open = bills.filter((bill) => billLabel(bill, today) !== "Paid" && !bill.dismissedAt);
  const still = open.filter((bill) => !bill.dueOn || bill.dueOn < monthEnd);
  const confirmed = bills.filter((bill) => {
    if (billLabel(bill, today) !== "Paid") return false;
    const day = confirmedDay(bill.confirmedAt, timeZone) ?? bill.dueOn;
    return Boolean(day && day.startsWith(month));
  });

  return {
    monthLabel: monthLabel(today),
    stillToConfirm: addTotals(still),
    stillToConfirmCount: still.filter((bill) => bill.amountDueCents !== null).length,
    confirmedThisMonth: addTotals(confirmed),
    confirmedCount: confirmed.length,
    reviewCount: bills.filter((bill) => bill.needsReview && !bill.dismissedAt).length,
    pastDueCount: open.filter((bill) => billLabel(bill, today) === "Past due, not confirmed").length,
    dueThisWeekCount: open.filter((bill) => {
      const label = billLabel(bill, today);
      return label === "Due soon" || label === "Autopay, check it";
    }).length,
  };
}
