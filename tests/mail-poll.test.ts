import { expect, test } from "vitest";
import { MAIL_FETCH_LIMIT, mailIdsToFetch } from "../src/lib/mail-poll";

test("mail poll fetches only this household and skips mail already saved", () => {
  const ids = mailIdsToFetch(
    [
      { id: "saved", to: ["h-msd@bills.myworldwisdom.com"] },
      { id: "other", to: ["h-other@bills.myworldwisdom.com"] },
      { id: "fresh", to: ["Household <h-msd@bills.myworldwisdom.com>"] },
      { id: "unknown", to: [] },
    ],
    "h-msd",
    new Set(["saved"]),
  );
  expect(ids).toEqual(["fresh", "unknown"]);
});

test("a Gmail forwarding confirmation is fetched before other household mail", () => {
  const ids = mailIdsToFetch(
    [
      { id: "bill-1", to: ["h-msd@bills.myworldwisdom.com"], from: "biller@example.com", subject: "Your bill" },
      { id: "bill-2", to: ["h-msd@bills.myworldwisdom.com"], from: "biller@example.com", subject: "Invoice" },
      { id: "bill-3", to: ["h-msd@bills.myworldwisdom.com"], from: "biller@example.com", subject: "Statement" },
      { id: "bill-4", to: ["h-msd@bills.myworldwisdom.com"], from: "biller@example.com", subject: "Due" },
      {
        id: "confirm",
        to: ["h-msd@bills.myworldwisdom.com"],
        from: "noreply@google.com",
        subject: "Gmail Forwarding Confirmation",
      },
    ],
    "h-msd",
    new Set(),
  );
  expect(ids[0]).toBe("confirm");
  expect(ids).toHaveLength(MAIL_FETCH_LIMIT);
});

test("mail poll fetches only a few new messages in one request", () => {
  const items = Array.from({ length: 12 }, (_, index) => ({
    id: `mail-${index}`,
    to: ["h-msd@bills.myworldwisdom.com"],
  }));
  expect(mailIdsToFetch(items, "h-msd", new Set())).toHaveLength(MAIL_FETCH_LIMIT);
  expect(MAIL_FETCH_LIMIT).toBeLessThan(10);
});
