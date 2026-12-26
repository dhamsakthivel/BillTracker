import { describe, expect, it } from "vitest";
import { billLabel } from "../src/lib/status";
import { todayInZone } from "../src/lib/dates";

const base = {
  paymentState: "unconfirmed" as const,
  needsReview: false,
  autopay: false,
  dueOn: "2026-12-30",
  dismissedAt: null,
};

describe("bill labels", () => {
  it("checks paid before every other label", () => {
    expect(billLabel({ ...base, paymentState: "confirmed", needsReview: true }, "2026-12-26")).toBe("Paid");
    expect(billLabel({ ...base, paymentState: "matched" }, "2026-12-26")).toBe("Paid");
  });

  it("uses the required order", () => {
    expect(billLabel({ ...base, needsReview: true, dueOn: "2026-12-01" }, "2026-12-26")).toBe("Needs review");
    expect(billLabel({ ...base, autopay: true, dueOn: "2026-12-24" }, "2026-12-26")).toBe("Autopay, check it");
    expect(billLabel({ ...base, dueOn: "2026-12-20" }, "2026-12-26")).toBe("Past due, not confirmed");
    expect(billLabel({ ...base, dueOn: "2026-12-30" }, "2026-12-26")).toBe("Due soon");
    expect(billLabel({ ...base, dueOn: "2027-01-20" }, "2026-12-26")).toBe("Upcoming");
  });

  it("shows past due for autopay only after more than 5 days", () => {
    expect(billLabel({ ...base, autopay: true, dueOn: "2026-12-21" }, "2026-12-26")).toBe("Autopay, check it");
    expect(billLabel({ ...base, autopay: true, dueOn: "2026-12-20" }, "2026-12-26")).toBe("Past due, not confirmed");
  });

  it("uses the household timezone around midnight", () => {
    const instant = new Date("2026-12-27T03:30:00Z");
    expect(todayInZone("America/Halifax", instant)).toBe("2026-12-26");
    expect(todayInZone("America/Vancouver", instant)).toBe("2026-12-26");
    const later = new Date("2026-12-27T08:30:00Z");
    expect(todayInZone("America/Halifax", later)).toBe("2026-12-27");
    expect(todayInZone("America/Vancouver", later)).toBe("2026-12-27");
    const edge = new Date("2026-12-27T04:30:00Z");
    expect(todayInZone("America/Halifax", edge)).toBe("2026-12-27");
    expect(todayInZone("America/Vancouver", edge)).toBe("2026-12-26");
  });
});
