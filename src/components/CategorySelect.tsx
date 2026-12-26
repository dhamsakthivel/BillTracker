import { BILL_CATEGORIES, CATEGORY_LABEL, type BillCategory } from "@/lib/category";

export function CategorySelect({
  name = "category",
  value,
  allowAuto = false,
}: {
  name?: string;
  value?: BillCategory | "";
  allowAuto?: boolean;
}) {
  return (
    <select name={name} defaultValue={value ?? ""} className="rounded-lg border border-[#e4e6ea] px-3">
      {allowAuto ? <option value="">From the biller name</option> : null}
      {BILL_CATEGORIES.map((category) => (
        <option key={category} value={category}>
          {CATEGORY_LABEL[category]}
        </option>
      ))}
    </select>
  );
}
