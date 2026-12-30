import { expect, test } from "vitest";
import { mailCheckMessage } from "../src/lib/mail-check";

test("mail check says when nothing new arrived", () => {
  expect(mailCheckMessage({ bills: 0, confirmation: false })).toBe(
    "Checked for new mail. Nothing new arrived.",
  );
});

test("mail check points a new bill to Needs review", () => {
  expect(mailCheckMessage({ bills: 1, confirmation: false })).toBe("A new bill is in Needs review.");
  expect(mailCheckMessage({ bills: 2, confirmation: true })).toBe("2 new bills are in Needs review.");
});

test("mail check points to a forwarding confirmation", () => {
  expect(mailCheckMessage({ bills: 0, confirmation: true })).toBe(
    "Gmail sent a forwarding confirmation. Confirm it on this page.",
  );
});
