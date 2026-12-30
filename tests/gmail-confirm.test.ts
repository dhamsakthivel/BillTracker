import { expect, test } from "vitest";
import {
  confirmationLooksAccepted,
  extractConfirmForm,
  googleConfirmRequestUrl,
} from "../src/lib/gmail-confirm";
import { safeConfirmUrl } from "../src/lib/gmail-confirm-url";

test("google confirmation urls stay on Google verify links", () => {
  expect(safeConfirmUrl("https://mail-settings.google.com/mail/vf-abc")).toBe(
    "https://mail-settings.google.com/mail/vf-abc",
  );
  expect(safeConfirmUrl("https://evil.example/mail/vf-abc")).toBeNull();
  expect(googleConfirmRequestUrl("https://mail-settings.google.com/mail/vf-[abc]")).toBe(
    "https://mail-settings.google.com/mail/vf-%5Babc%5D",
  );
});

test("a Google confirmation page can be recognized and submitted", () => {
  expect(confirmationLooksAccepted("<h1>Confirmation Success!</h1>")).toBe(true);
  expect(confirmationLooksAccepted("<p>Please confirm</p>")).toBe(false);
  expect(
    extractConfirmForm(
      `<form action="https://mail.google.com/mail/vf-abc" method="post">
        <input type="hidden" name="confirm" value="1" />
        <input type="submit" value="Confirm" />
      </form>`,
      "https://mail.google.com/mail/vf-abc",
    ),
  ).toEqual({
    action: "https://mail.google.com/mail/vf-abc",
    body: "confirm=1",
  });
});
