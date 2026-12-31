import "server-only";
import { googleCallbackUrl } from "@/lib/public-host";
import { randomToken } from "./crypto";
import { saveLoginState, type LoginIntent } from "./accounts";
import { grokPublished } from "./live";

export function googleLoginConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export function loginRedirectUri(request: Request) {
  const configured = process.env.GOOGLE_LOGIN_REDIRECT_URI?.trim() ?? "";
  if (configured) return configured;
  if (grokPublished()) return "";
  return googleCallbackUrl(request);
}

export async function startGoogleLogin(request: Request, intent: LoginIntent) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const redirectUri = loginRedirectUri(request);
  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET?.trim() || !redirectUri) {
    throw new Error("Google sign-in is not configured");
  }
  const state = randomToken();
  await saveLoginState(state, intent);
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return { url: url.toString(), state };
}

export async function finishGoogleLogin(request: Request, code: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  const redirectUri = loginRedirectUri(request);
  if (!clientId || !clientSecret || !redirectUri) throw new Error("Google sign-in is not configured");
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const token = (await response.json()) as { id_token?: string };
  if (!response.ok || !token.id_token) throw new Error("Google did not complete sign-in");
  const profile = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token.id_token)}`,
  );
  const info = (await profile.json()) as {
    aud?: string;
    iss?: string;
    sub?: string;
    email?: string;
    email_verified?: string | boolean;
    exp?: string;
  };
  const verified = info.email_verified === true || info.email_verified === "true";
  const issuerOk = info.iss === "accounts.google.com" || info.iss === "https://accounts.google.com";
  const expires = Number(info.exp ?? 0);
  if (
    !profile.ok ||
    info.aud !== clientId ||
    !issuerOk ||
    !info.sub ||
    !info.email ||
    !verified ||
    !Number.isFinite(expires) ||
    expires * 1000 <= Date.now()
  ) {
    throw new Error("Google did not confirm this Gmail account");
  }
  return { googleSub: info.sub, email: info.email.trim().toLowerCase() };
}
