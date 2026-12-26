import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";

export function todayInZone(timeZone: string, now = new Date()): string {
  return format(new TZDate(now, timeZone), "yyyy-MM-dd");
}

export function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86400000);
}

export function formatDue(isoDate: string | null): string {
  if (!isoDate) return "Date needed";
  const [year, month, day] = isoDate.split("-").map(Number);
  return format(new Date(Date.UTC(year, month - 1, day)), "d MMM yyyy");
}

export { addDays };
