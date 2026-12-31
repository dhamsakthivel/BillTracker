import { expect, test } from "vitest";
import {
  allowedPublicHost,
  gmailCallbackUrl,
  googleCallbackUrl,
  redirectForRequest,
} from "../src/lib/public-host";

test("custom domain, workers.dev, and the published app can start Google sign-in", () => {
  expect(allowedPublicHost("myworldwisdom.com")).toBe(true);
  expect(allowedPublicHost("www.myworldwisdom.com")).toBe(true);
  expect(allowedPublicHost("bill-tracker.example.workers.dev")).toBe(true);
  expect(allowedPublicHost("home-bill-tracker.apps.grok.bot")).toBe(true);
  expect(allowedPublicHost("evil.example")).toBe(false);
});

test("Google callback stays on the public host", () => {
  expect(googleCallbackUrl(new Request("https://myworldwisdom.com/login"))).toBe(
    "https://myworldwisdom.com/api/auth/google/callback",
  );
  expect(googleCallbackUrl(new Request("http://localhost:3000/login"))).toBe(
    "http://localhost:3000/api/auth/google/callback",
  );
  expect(googleCallbackUrl(new Request("https://home-bill-tracker.apps.grok.bot/login"))).toBe(
    "https://home-bill-tracker.apps.grok.bot/api/auth/google/callback",
  );
  expect(googleCallbackUrl(new Request("https://evil.example/login"))).toBe("");
});

test("the published app keeps its callback when the host sees an internal address", () => {
  const previous = process.env.CURSOR_APP_ID;
  process.env.CURSOR_APP_ID = "app_test";
  try {
    const internal = new Request("https://internal.example/api/auth/google");
    expect(googleCallbackUrl(internal)).toBe(
      "https://home-bill-tracker.apps.grok.bot/api/auth/google/callback",
    );
    expect(gmailCallbackUrl(internal)).toBe(
      "https://home-bill-tracker.apps.grok.bot/api/gmail/callback",
    );
    expect(
      redirectForRequest(internal, "/api/auth/google/callback", "https://myworldwisdom.com/api/gmail/callback"),
    ).toBe("https://home-bill-tracker.apps.grok.bot/api/auth/google/callback");
  } finally {
    if (previous === undefined) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = previous;
  }
});

test("a saved redirect on another host or path is ignored", () => {
  const grok = new Request("https://home-bill-tracker.apps.grok.bot/api/auth/google");
  expect(
    redirectForRequest(grok, "/api/auth/google/callback", "https://myworldwisdom.com/api/gmail/callback"),
  ).toBe("https://home-bill-tracker.apps.grok.bot/api/auth/google/callback");
  expect(gmailCallbackUrl(new Request("https://www.myworldwisdom.com/api/gmail/connect"))).toBe(
    "https://www.myworldwisdom.com/api/gmail/callback",
  );
  expect(
    redirectForRequest(
      new Request("https://myworldwisdom.com/api/gmail/connect"),
      "/api/gmail/callback",
      "https://myworldwisdom.com/api/auth/google/callback",
    ),
  ).toBe("https://myworldwisdom.com/api/gmail/callback");
});
