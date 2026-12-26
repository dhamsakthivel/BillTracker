import { expect, test } from "vitest";
import { categoryFromBillerName, resolveCategory } from "../src/lib/category";
import { splitConfirmedMonth } from "../src/lib/spend";

test("biller names map to household categories", () => {
  expect(categoryFromBillerName("Hydro One")).toBe("utilities");
  expect(categoryFromBillerName("Nova Scotia Power")).toBe("utilities");
  expect(categoryFromBillerName("City Water")).toBe("utilities");
  expect(categoryFromBillerName("Bell")).toBe("phone_internet");
  expect(categoryFromBillerName("Rogers")).toBe("phone_internet");
  expect(categoryFromBillerName("Intact Insurance")).toBe("insurance");
  expect(categoryFromBillerName("Rent")).toBe("housing");
  expect(categoryFromBillerName("Netflix")).toBe("subscriptions");
  expect(categoryFromBillerName("Canada Revenue Agency")).toBe("tax");
  expect(categoryFromBillerName("Presto")).toBe("transport");
  expect(categoryFromBillerName("Corner Shop")).toBe("other");
  expect(categoryFromBillerName("Bell")).not.toBe(categoryFromBillerName("Campbell"));
});

test("a saved category wins over the biller name", () => {
  expect(resolveCategory("housing", "Hydro One")).toBe("housing");
  expect(resolveCategory(null, "Hydro One")).toBe("utilities");
  expect(resolveCategory("unknown", "Bell")).toBe("phone_internet");
});

const base = {
  paymentState: "confirmed" as const,
  needsReview: false,
  autopay: false,
  dismissedAt: null,
  currency: "CAD",
  category: null,
};

test("confirmed bills split by category for the month", () => {
  const split = splitConfirmedMonth(
    [
      {
        ...base,
        id: "1",
        billerName: "Hydro One",
        amountDueCents: 14210,
        dueOn: "2026-12-20",
        confirmedAt: "2026-12-12T15:00:00Z",
      },
      {
        ...base,
        id: "2",
        billerName: "City Water",
        amountDueCents: 6840,
        dueOn: "2026-12-10",
        confirmedAt: "2026-12-11T15:00:00Z",
      },
      {
        ...base,
        id: "3",
        billerName: "Bell",
        amountDueCents: 8900,
        dueOn: "2026-12-08",
        confirmedAt: "2026-12-09T15:00:00Z",
      },
      {
        ...base,
        id: "4",
        billerName: "Hydro One",
        amountDueCents: 10000,
        dueOn: "2026-11-20",
        confirmedAt: "2026-11-21T15:00:00Z",
      },
      {
        ...base,
        id: "5",
        billerName: "Rent",
        amountDueCents: 180000,
        dueOn: "2026-12-01",
        paymentState: "unconfirmed",
        confirmedAt: null,
      },
      {
        ...base,
        id: "6",
        billerName: "Rogers",
        amountDueCents: null,
        dueOn: "2026-12-04",
        confirmedAt: "2026-12-05T15:00:00Z",
      },
    ],
    "2026-12-26",
    "America/Halifax",
  );

  expect(split.monthLabel).toBe("December 2026");
  expect(split.confirmedCount).toBe(4);
  expect(split.missingAmountCount).toBe(1);
  expect(split.currencies).toHaveLength(1);
  expect(split.currencies[0]?.totalCents).toBe(29950);
  expect(split.currencies[0]?.categories.map((row) => [row.category, row.cents])).toEqual([
    ["utilities", 21050],
    ["phone_internet", 8900],
  ]);
  expect(split.currencies[0]?.categories[0]?.bills.map((bill) => bill.billerName)).toEqual(["Hydro One", "City Water"]);
});
