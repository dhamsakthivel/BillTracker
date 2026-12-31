import "server-only";
import { GMAIL_SETTINGS_MISSING, GMAIL_SETTINGS_SCOPE, gmailSettingsGranted, gmailSetupError } from "@/lib/gmail-filter";
import { gmailCallbackUrl, redirectForRequest } from "@/lib/public-host";
import { gmailSettingsBody } from "@/lib/gmail-response";
import { hashToken, randomToken } from "../crypto";
import { db } from "../db";
import { requireHousehold } from "../data/households";
import { requireUser } from "../auth";

export function gmailConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export function redirectUri(request?: Request) {
  if (request) {
    return (
      redirectForRequest(request, "/api/gmail/callback", process.env.GOOGLE_REDIRECT_URI?.trim() ?? "") ||
      gmailCallbackUrl(request)
    );
  }
  return process.env.GOOGLE_REDIRECT_URI?.trim() ?? "";
}

export async function startGmailConnect(request: Request) {
  const redirect = redirectUri(request);
  if (!gmailConfigured() || !redirect) throw new Error("Gmail connection is not configured");
  const user = await requireUser();
  const household = await requireHousehold();
  if (household.role !== "owner") throw new Error("Only the owner can connect Gmail");
  const state = randomToken();
  await db().query("delete from public.gmail_oauth_states where expires_at <= now()");
  await db().query(
    `insert into public.gmail_oauth_states (state_hash, household_id, user_id, expires_at)
     values ($1, $2, $3, now() + interval '15 minutes')`,
    [hashToken(state), household.id, user.id],
  );
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!.trim());
  url.searchParams.set("redirect_uri", redirect);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("scope", `openid email ${GMAIL_SETTINGS_SCOPE}`);
  url.searchParams.set("state", state);
  return url.toString();
}

export async function finishGmailConnect(request: Request, code: string, state: string) {
  const redirect = redirectUri(request);
  if (!gmailConfigured() || !redirect) throw new Error("Gmail connection is not configured");
  const user = await requireUser();
  const household = await requireHousehold();
  const saved = await db().query(
    `delete from public.gmail_oauth_states
     where state_hash = $1 and household_id = $2 and user_id = $3 and expires_at > now()
     returning household_id`,
    [hashToken(state), household.id, user.id],
  );
  if (!saved.rowCount) throw new Error("The Gmail connection request expired. Start again.");
  const body = new URLSearchParams({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
    redirect_uri: redirect,
    grant_type: "authorization_code",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const token = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    scope?: string;
    error?: string;
  };
  if (!response.ok || !token.access_token) throw new Error("Google did not complete the Gmail connection");
  if (!token.refresh_token) throw new Error("Google did not return a saved Gmail connection. Connect again.");
  if (!gmailSettingsGranted(token.scope)) throw new Error(GMAIL_SETTINGS_MISSING);
  await assertGmailSettingsAccess(token.access_token);
  const profile = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${token.access_token}` },
  });
  const info = (await profile.json()) as { email?: string };
  if (!profile.ok || !info.email) throw new Error("Google did not return the connected email");
  return { email: info.email.toLowerCase(), refreshToken: token.refresh_token, accessToken: token.access_token };
}

export async function accessTokenFromRefresh(refreshToken: string) {
  const body = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
    grant_type: "refresh_token",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const token = (await response.json()) as { access_token?: string; scope?: string };
  if (!response.ok || !token.access_token) throw new Error("Gmail connection expired. Connect Gmail again.");
  if (!gmailSettingsGranted(token.scope)) throw new Error(GMAIL_SETTINGS_MISSING);
  return token.access_token;
}

async function assertGmailSettingsAccess(accessToken: string) {
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/settings/forwardingAddresses", {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (response.ok || response.status === 204) return;
  const body = gmailSettingsBody(response.status, await response.text());
  throw new Error(gmailSetupError(body.error?.message || GMAIL_SETTINGS_MISSING));
}
