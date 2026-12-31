import { addDaysIso } from "@/lib/dates";
import { BILL_FILTER_QUERY } from "@/lib/gmail-filter";

export function mailboxFilterQuery() {
  return BILL_FILTER_QUERY;
}

export function validMailDate(value: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.toISOString().slice(0, 10) !== value) return false;
  return value <= today;
}

export function pastMailSearch(fromDate: string) {
  const [year, month, day] = addDaysIso(fromDate, -1).split("-");
  return `${mailboxFilterQuery()} after:${year}/${month}/${day}`;
}
