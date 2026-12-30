import { expect, test } from "vitest";
import { extractBillFields } from "../src/lib/bill-fields";

test("reads a labeled amount and a Canadian due date", () => {
  expect(
    extractBillFields("Your power bill is ready\nDue on: 01/04/2027\nAmount due: $325.76"),
  ).toEqual({ amountDueCents: 32576, dueOn: "2027-04-01" });
});

test("reads a named due date and an insurance premium", () => {
  expect(
    extractBillFields("Premium due: $1,240.00\nPayment due by January 15, 2027"),
  ).toEqual({ amountDueCents: 124000, dueOn: "2027-01-15" });
});

test("leaves amount and due date empty when the mail does not label them", () => {
  expect(extractBillFields("Thanks for your payment of $20.00 on March 2, 2026")).toEqual({
    amountDueCents: null,
    dueOn: null,
  });
});
