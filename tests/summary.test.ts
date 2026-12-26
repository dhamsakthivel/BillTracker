import { expect, test } from "vitest";
import { summarizeMonth } from "../src/lib/summary";

const base = {
  paymentState: "unconfirmed" as const,
  needsReview: false,
  autopay: false,
  dismissedAt: null,
  confirmedAt: null,
  currency: "CAD",
};

test("month summary counts confirmation, not income", () => {
  const summary = summarizeMonth(
    [
      { ...base, amountDueCents: 14210, dueOn: "2026-12-31" },
      { ...base, amountDueCents: 6840, dueOn: "2026-12-24" },
      { ...base, amountDueCents: null, dueOn: null, needsReview: true },
      {
        ...base,
        amountDueCents: 4500,
        dueOn: "2026-12-10",
        paymentState: "confirmed",
        confirmedAt: "2026-12-12T15:00:00Z",
      },
      { ...base, amountDueCents: 9000, dueOn: "2027-01-15" },
    ],
    "2026-12-26",
    "America/Halifax",
  );

  expect(summary.monthLabel).toBe("December 2026");
  expect(summary.stillToConfirm).toEqual([{ currency: "CAD", cents: 21050 }]);
  expect(summary.stillToConfirmCount).toBe(2);
  expect(summary.confirmedThisMonth).toEqual([{ currency: "CAD", cents: 4500 }]);
  expect(summary.confirmedCount).toBe(1);
  expect(summary.reviewCount).toBe(1);
  expect(summary.pastDueCount).toBe(1);
  expect(summary.dueThisWeekCount).toBe(1);
});
