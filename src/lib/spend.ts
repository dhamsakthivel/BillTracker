import { categoryFromBillerName, categoryLabel, resolveCategory, type BillCategory } from "./category";
import { confirmedDay, monthLabel } from "./summary";
import { billLabel, type StatusInput } from "./status";

export type SpendBill = StatusInput & {
  id: string;
  billerName: string;
  amountDueCents: number | null;
  currency: string;
  confirmedAt: string | null;
  category: string | null;
};

export type SpendBillLine = {
  id: string;
  billerName: string;
  cents: number;
};

export type CategorySpend = {
  category: BillCategory;
  label: string;
  cents: number;
  share: number;
  bills: SpendBillLine[];
};

export type CurrencySpend = {
  currency: string;
  totalCents: number;
  categories: CategorySpend[];
};

export type MonthSpend = {
  month: string;
  monthLabel: string;
  currencies: CurrencySpend[];
  confirmedCount: number;
  missingAmountCount: number;
};

export function splitConfirmedMonth(bills: SpendBill[], today: string, timeZone: string, month = today.slice(0, 7)): MonthSpend {
  const confirmed = bills.filter((bill) => {
    if (bill.dismissedAt || billLabel(bill, today) !== "Paid") return false;
    const day = confirmedDay(bill.confirmedAt, timeZone) ?? bill.dueOn;
    return Boolean(day && day.startsWith(month));
  });
  const withAmount = confirmed.filter((bill) => bill.amountDueCents !== null);
  const byCurrency = new Map<string, SpendBill[]>();
  for (const bill of withAmount) {
    const rows = byCurrency.get(bill.currency) ?? [];
    rows.push(bill);
    byCurrency.set(bill.currency, rows);
  }

  const currencies = [...byCurrency.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currency, rows]) => {
      const totalCents = rows.reduce((sum, bill) => sum + (bill.amountDueCents ?? 0), 0);
      const grouped = new Map<BillCategory, SpendBillLine[]>();
      for (const bill of rows) {
        const category = resolveCategory(bill.category, bill.billerName);
        const lines = grouped.get(category) ?? [];
        lines.push({
          id: bill.id,
          billerName: bill.billerName,
          cents: bill.amountDueCents ?? 0,
        });
        grouped.set(category, lines);
      }
      const categories = [...grouped.entries()]
        .map(([category, lines]) => {
          const cents = lines.reduce((sum, line) => sum + line.cents, 0);
          return {
            category,
            label: categoryLabel(category),
            cents,
            share: totalCents === 0 ? 0 : cents / totalCents,
            bills: lines.sort((left, right) => right.cents - left.cents || left.billerName.localeCompare(right.billerName)),
          };
        })
        .sort((left, right) => right.cents - left.cents || left.label.localeCompare(right.label));
      return { currency, totalCents, categories };
    });

  return {
    month,
    monthLabel: monthLabel(`${month}-01`),
    currencies,
    confirmedCount: confirmed.length,
    missingAmountCount: confirmed.length - withAmount.length,
  };
}

export function suggestedCategory(billerName: string) {
  return categoryFromBillerName(billerName);
}
