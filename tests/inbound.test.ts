import { expect, test } from "vitest";
import {
  billerName,
  forwardedBiller,
  dmarcResult,
  extractConfirmCode,
  extractConfirmUrl,
  householdLocalPart,
  isGoogleForwardingMail,
  matchingLocalParts,
  reviewReason,
} from "../src/server/inbound/parse";

test("household lookup uses the receiving domain", () => {
  expect(householdLocalPart("h-abc@kiarpi.resend.app", "kiarpi.resend.app")).toBe("h-abc");
  expect(householdLocalPart("Person <h-abc@kiarpi.resend.app>", "kiarpi.resend.app")).toBe("h-abc");
  expect(householdLocalPart("h-abc@in.yourapp.com", "kiarpi.resend.app")).toBeNull();
  expect(matchingLocalParts(["user@gmail.com", "h-one@kiarpi.resend.app"], "kiarpi.resend.app")).toEqual(["h-one"]);
});

test("google confirmation accepts only a google https link", () => {
  expect(isGoogleForwardingMail("Gmail <forwarding-noreply@google.com>", "Gmail Forwarding Confirmation")).toBe(true);
  expect(isGoogleForwardingMail("Gmail <forwarding-noreply@evil.com>", "Gmail Forwarding Confirmation")).toBe(false);
  expect(
    extractConfirmUrl("Confirm https://mail-settings.google.com/mail/vf-abc and ignore https://evil.example/phish"),
  ).toBe("https://mail-settings.google.com/mail/vf-abc");
  expect(extractConfirmUrl("https://mail.google.com/mail/u/0/#settings")).toBeNull();
  expect(extractConfirmUrl("https://mail-settings.google.com/mail/uf-cancel")).toBeNull();
  expect(
    extractConfirmUrl(
      "https://mail-settings.google.com/mail/vf-%5Babc%5D then https://mail-settings.google.com/mail/uf-cancel",
    ),
  ).toBe("https://mail-settings.google.com/mail/vf-%5Babc%5D");
  expect(extractConfirmUrl("http://mail-settings.google.com/mail/vf-abc")).toBeNull();
  expect(extractConfirmCode("Confirmation code: 482917365")).toBe("482917365");
  expect(extractConfirmCode("Gmail Forwarding Confirmation (#482917365)")).toBe("482917365");
  expect(
    extractConfirmUrl("https://mail-settings.google.com/mail/vf-\nabc123"),
  ).toBe("https://mail-settings.google.com/mail/vf-abc123");
  expect(
    extractConfirmUrl("https://mail-settings.google.com/mail/vf- abc123 Confirmation code: 482917365"),
  ).toBe("https://mail-settings.google.com/mail/vf-abc123");
  expect(dmarcResult({ authentication: { dmarc: "pass" } })).toBe("pass");
  expect(dmarcResult({ headers: { "authentication-results": "mx; dmarc=fail" } })).toBe("fail");
});

test("forwarded bills stay in review with a plain reason", () => {
  expect(reviewReason({ handForwarded: true, dmarc: "pass" })).toContain("by hand");
  expect(reviewReason({ handForwarded: false, dmarc: "fail" })).toContain("could not be verified");
  expect(reviewReason({ handForwarded: false, dmarc: "pass" })).toContain("sender is new");
  expect(billerName("Hydro One <bills@hydroone.example>")).toBe("Hydro One");
  expect(
    forwardedBiller(
      "Forwarded message From: Rogers <notifications@rci.rogers.com> Date: Mon, 21 Dec 2026 Subject: your bill is ready",
      "gmail.com",
    ),
  ).toBe("Rogers");
  expect(matchingLocalParts(["h-one@kiarpi.resend.app", "user@gmail.com"], "kiarpi.resend.app")).toEqual(["h-one"]);
});
