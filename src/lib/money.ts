export function formatMoney(cents: number | null, currency: string): string {
  if (cents === null) return "Amount needed";
  const formatted = new Intl.NumberFormat("en-CA", { style: "currency", currency }).format(cents / 100);
  return `${formatted} ${currency}`;
}

export function parseMoneyToCents(input: string): number | null {
  const cleaned = input.replace(/[^0-9.]/g, "");
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0 || value > 100000) return null;
  return Math.round(value * 100);
}

export function totalsByCurrency(rows: { amount_due_cents: number | null; currency: string }[]) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (row.amount_due_cents === null) continue;
    totals.set(row.currency, (totals.get(row.currency) ?? 0) + row.amount_due_cents);
  }
  return [...totals.entries()].map(([currency, cents]) => ({ currency, cents }));
}
