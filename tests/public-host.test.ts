import { expect, test } from "vitest";
import { allowedPublicHost, googleCallbackUrl } from "../src/lib/public-host";

test("custom domain and workers.dev hosts can start Google sign-in", () => {
  expect(allowedPublicHost("myworldwisdom.com")).toBe(true);
  expect(allowedPublicHost("www.myworldwisdom.com")).toBe(true);
  expect(allowedPublicHost("bill-tracker.example.workers.dev")).toBe(true);
  expect(allowedPublicHost("evil.example")).toBe(false);
});

test("Google callback stays on the public host", () => {
  expect(googleCallbackUrl(new Request("https://myworldwisdom.com/login"))).toBe(
    "https://myworldwisdom.com/api/auth/google/callback",
  );
  expect(googleCallbackUrl(new Request("http://localhost:3000/login"))).toBe(
    "http://localhost:3000/api/auth/google/callback",
  );
  expect(googleCallbackUrl(new Request("https://evil.example/login"))).toBe("");
});
