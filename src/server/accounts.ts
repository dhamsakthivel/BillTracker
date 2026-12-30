import "server-only";
import { db } from "./db";
import { hashToken, randomToken } from "./crypto";

export const SESSION_COOKIE = "bill_session";
export const OAUTH_STATE_COOKIE = "bill_login_state";
const SESSION_DAYS = 30;

export type LoginIntent = "login" | "signup";

export function cookieValue(header: string | null, name: string) {
  if (!header) return "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

export function sessionCookie(token: string, secure: boolean) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 24 * 60 * 60}${secure ? "; Secure" : ""}`;
}

export function clearSessionCookie(secure: boolean) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export function stateCookie(state: string, secure: boolean) {
  return `${OAUTH_STATE_COOKIE}=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=900${secure ? "; Secure" : ""}`;
}

export function clearStateCookie(secure: boolean) {
  return `${OAUTH_STATE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export async function accountForSession(token: string) {
  if (!token) return null;
  const result = await db().query(
    `select a.id, a.email
     from public.account_sessions s
     join public.accounts a on a.id = s.account_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [hashToken(token)],
  );
  const row = result.rows[0] as { id: string; email: string } | undefined;
  return row ?? null;
}

export async function createSession(accountId: string) {
  const token = randomToken();
  await db().query("delete from public.account_sessions where expires_at <= now()");
  await db().query(
    `insert into public.account_sessions (token_hash, account_id, expires_at)
     values ($1, $2, now() + interval '30 days')`,
    [hashToken(token), accountId],
  );
  return token;
}

export async function deleteSession(token: string) {
  if (!token) return;
  await db().query("delete from public.account_sessions where token_hash = $1", [hashToken(token)]);
}

export async function saveLoginState(state: string, intent: LoginIntent) {
  await db().query("delete from public.login_oauth_states where expires_at <= now()");
  await db().query(
    `insert into public.login_oauth_states (state_hash, intent, expires_at)
     values ($1, $2, now() + interval '15 minutes')`,
    [hashToken(state), intent],
  );
}

export async function takeLoginState(state: string) {
  const result = await db().query(
    `delete from public.login_oauth_states
     where state_hash = $1 and expires_at > now()
     returning intent`,
    [hashToken(state)],
  );
  const intent = result.rows[0]?.intent;
  return intent === "signup" || intent === "login" ? intent : null;
}

export async function accountIdForGoogle(input: {
  googleSub: string;
  email: string;
  intent: LoginIntent;
  stage: string;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await db().query("select id, email from public.accounts where google_sub = $1", [input.googleSub]);
  const account = existing.rows[0] as { id: string; email: string } | undefined;
  if (account) {
    if (account.email !== email) {
      await db().query("update public.accounts set email = $2 where id = $1", [account.id, email]);
    }
    return account.id;
  }

  const member = await db().query(
    `select m.user_id
     from public.household_members m
     join public.households h on h.id = m.household_id
     where lower(m.email) = $1 and h.stage = $2
     order by case when m.role = 'owner' then 0 else 1 end, h.created_at
     limit 1`,
    [email, input.stage],
  );
  const memberId = member.rows[0]?.user_id as string | undefined;
  if (!memberId && input.intent === "login") return null;

  const id = memberId ?? `google:${input.googleSub}`;
  await db().query(
    `insert into public.accounts (id, google_sub, email)
     values ($1, $2, $3)
     on conflict (google_sub) do nothing`,
    [id, input.googleSub, email],
  );
  const saved = await db().query("select id from public.accounts where google_sub = $1", [input.googleSub]);
  return (saved.rows[0]?.id as string | undefined) ?? null;
}

export async function ensureLocalAccount(id: string, email: string) {
  await db().query(
    `insert into public.accounts (id, google_sub, email)
     values ($1, $2, $3)
     on conflict (id) do nothing`,
    [id, `local:${id}`, email.trim().toLowerCase()],
  );
}
