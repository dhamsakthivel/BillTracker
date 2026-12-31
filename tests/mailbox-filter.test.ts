import { expect, test } from "vitest";
import { mailboxFilterQuery, pastMailSearch, validMailDate } from "../src/lib/mailbox-filter";

test("the mailbox filter search matches bill subjects", () => {
  expect(mailboxFilterQuery()).toContain("payment reminder");
  expect(mailboxFilterQuery()).toContain("invoice");
});

test("a past-mail run starts on the chosen date", () => {
  expect(validMailDate("2026-03-01", "2026-12-31")).toBe(true);
  expect(validMailDate("2027-01-01", "2026-12-31")).toBe(false);
  expect(validMailDate("2026-02-31", "2026-12-31")).toBe(false);
  expect(pastMailSearch("2026-03-01")).toBe(`${mailboxFilterQuery()} after:2026/02/28`);
});
