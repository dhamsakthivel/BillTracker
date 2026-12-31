import { expect, test } from "vitest";
import {
  billerName,
  displayMailText,
  forwardedBiller,
  cleanMailText,
  dmarcResult,
  extractConfirmCode,
  extractConfirmUrl,
  householdLocalPart,
  inboundDomain,
  isGoogleForwardingMail,
  matchingLocalParts,
  reviewReason,
} from "../src/server/inbound/parse";

test("household mail uses the bills receiving domain", () => {
  expect(inboundDomain()).toBe("bills.myworldwisdom.com");
  expect(householdLocalPart("h-abc@bills.myworldwisdom.com")).toBe("h-abc");
});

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

test("saved bill mail keeps the full message and the sender address", () => {
  const text = [
    "---------- Forwarded message ---------",
    "From: Nova Scotia Power <bills@nspower.example>",
    "Date: Fri, 4 Dec 2026 at 11:35",
    "Subject: Your power bill is ready to view",
    "",
    "Account #: 2603897-6",
    "Due on: 01/04/2027",
    "Amount due: $325.76",
    "Login to your online account",
    "https://nspower.example/pay/this-bill-continues-past-the-old-excerpt",
  ].join("\n");
  const shown = displayMailText(text, null);
  expect(shown).toContain("https://nspower.example/pay/this-bill-continues-past-the-old-excerpt");
  expect(shown).toContain("From: Nova Scotia Power <bills@nspower.example>");
  expect(shown.split("\n").length).toBeGreaterThan(6);
  expect(cleanMailText(text, null)).toContain("<bills@nspower.example>");
  expect(forwardedBiller(shown, "gmail.com")).toBe("Nova Scotia Power");
  expect(
    displayMailText("Short note", "<p>Your power bill summary</p><p>Amount due: $325.76</p><p>Due on: 01/04/2027</p>"),
  ).toContain("Amount due: $325.76");
  expect(
    displayMailText('From: Resend <a href="mailto:security@notifications.resend.com">security@notifications.resend.com</a>', null),
  ).toBe("From: Resend security@notifications.resend.com");
});
