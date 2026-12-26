import { expect, test } from "vitest";
import { BILL_FILTER_QUERY, filterAlreadyForwards, forwardingState } from "../src/lib/gmail-filter";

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
