import { expect, test } from "vitest";
import {
  BILL_FILTER_QUERY,
  EARLIER_BILL_FILTER_QUERY,
  PREVIOUS_BILL_FILTER_QUERY,
  GMAIL_SETTINGS_MISSING,
  GMAIL_SETTINGS_SCOPE,
  filterAlreadyForwards,
  forwardingCreateNeedsOwner,
  forwardingState,
  gmailSettingsGranted,
  gmailSetupError,
  previousBillFilterIds,
} from "../src/lib/gmail-filter";
import { gmailSettingsBody } from "../src/lib/gmail-response";

test("forwarding address state follows Gmail verification", () => {
  const address = "h-abc@kiarpi.resend.app";
  expect(forwardingState([], address)).toBe("missing");
  expect(
    forwardingState([{ forwardingEmail: address, verificationStatus: "pending" }], address),
  ).toBe("pending");
  expect(
    forwardingState([{ forwardingEmail: "H-ABC@kiarpi.resend.app", verificationStatus: "accepted" }], address),
  ).toBe("accepted");
});

test("the bill filter also catches insurance premium, renewal, and payment reminder mail", () => {
  expect(BILL_FILTER_QUERY).toContain("premium");
  expect(BILL_FILTER_QUERY).toContain("renewal");
  expect(BILL_FILTER_QUERY).toContain("insurance");
  expect(BILL_FILTER_QUERY).toContain("payment reminder");
});

test("an earlier bill filter is marked for replacement", () => {
  const address = "h-abc@kiarpi.resend.app";
  expect(
    previousBillFilterIds(
      [
        { id: "old", criteria: { query: PREVIOUS_BILL_FILTER_QUERY }, action: { forward: address } },
        { id: "earlier", criteria: { query: EARLIER_BILL_FILTER_QUERY }, action: { forward: address } },
      ],
      address,
    ),
  ).toEqual(["old", "earlier"]);
});

test("a Gmail connection without settings access is rejected", () => {
  expect(gmailSettingsGranted(undefined)).toBe(true);
  expect(gmailSettingsGranted(`openid email ${GMAIL_SETTINGS_SCOPE}`)).toBe(true);
  expect(gmailSettingsGranted("openid email profile")).toBe(false);
  expect(gmailSetupError("Request had insufficient authentication scopes.")).toBe(GMAIL_SETTINGS_MISSING);
  expect(gmailSetupError("Gmail did not create the bill filter")).toBe("Gmail did not create the bill filter");
});

test("personal Gmail create failures ask the owner to add the address", () => {
  expect(forwardingCreateNeedsOwner(403, "Request had insufficient authentication scopes.")).toBe(false);
  expect(
    forwardingCreateNeedsOwner(403, "Access restricted to service accounts that have been delegated domain-wide authority"),
  ).toBe(true);
  expect(forwardingCreateNeedsOwner(500, "backend error")).toBe(false);
});

test("an empty Gmail settings response is treated as no saved addresses", () => {
  expect(gmailSettingsBody(204, "")).toEqual({});
  expect(gmailSettingsBody(200, "")).toEqual({});
  expect(gmailSettingsBody(200, '{"forwardingAddresses":[]}')).toEqual({ forwardingAddresses: [] });
});

test("an existing bill filter is reused", () => {
  const address = "h-abc@kiarpi.resend.app";
  expect(
    filterAlreadyForwards(
      [{ criteria: { query: BILL_FILTER_QUERY }, action: { forward: address } }],
      address,
    ),
  ).toBe(true);
  expect(
    filterAlreadyForwards(
      [{ criteria: { query: "from:bell.ca" }, action: { forward: address } }],
      address,
    ),
  ).toBe(false);
});
