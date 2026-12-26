import { CategorySelect } from "@/components/CategorySelect";

export default function NewBillPage() {
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">Add a bill</h1>
      <form action="/forms" method="post" className="mt-6 flex flex-col gap-3">
        <input type="hidden" name="intent" value="add-bill" />
        <input type="hidden" name="back" value="/bills/new" />
        <label className="flex flex-col gap-1">
          Biller
          <input name="billerName" required className="rounded-lg border border-[#e4e6ea] px-3" />
        </label>
        <label className="flex flex-col gap-1">
          Amount
          <input name="amount" inputMode="decimal" className="rounded-lg border border-[#e4e6ea] px-3" />
        </label>
        <label className="flex flex-col gap-1">
          Currency
          <select name="currency" defaultValue="CAD" className="rounded-lg border border-[#e4e6ea] px-3">
            <option>CAD</option>
            <option>USD</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Due date
          <input name="dueOn" type="date" className="rounded-lg border border-[#e4e6ea] px-3" />
        </label>
        <label className="flex flex-col gap-1">
          Category
          <CategorySelect allowAuto />
        </label>
        <p className="text-sm text-slate-600">Leave this on the biller name unless the guess is wrong.</p>
        <label className="flex items-center gap-2">
          <input name="autopay" type="checkbox" className="min-h-0" />
          On autopay
        </label>
        <button className="rounded-lg bg-[#0b5d63] px-4 text-white">Save bill</button>
      </form>
    </div>
  );
}
