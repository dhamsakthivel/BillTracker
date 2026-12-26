import { billLabel, labelTone, type StatusInput } from "@/lib/status";

export function StatusBadge({ bill, today }: { bill: StatusInput; today: string }) {
  const label = billLabel(bill, today);
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-sm ${labelTone(label)}`}>
      <span aria-hidden="true">●</span>
      {label}
    </span>
  );
}
