import "server-only";
import { cookies } from "next/headers";
import { db } from "./db";
import { hashToken, randomCode, randomToken } from "./crypto";

const COOKIE = "bt_session";

export type SessionUser = { id: string; email: string };

export async function requestSignInCode(email: string) {
  const normalized = email.trim().toLowerCase();
  const code = randomCode();
  await db().query(
    "insert into public.sign_in_codes (email, code_hash, expires_at) values ($1, $2, now() + interval '10 minutes')",
    [normalized, hashToken(code)],
  );
  return { email: normalized, code };
}

export async function verifySignInCode(email: string, code: string) {
  const normalized = email.trim().toLowerCase();
  const found = await db().query(
    `select id from public.sign_in_codes
     where email = $1 and code_hash = $2 and consumed_at is null and expires_at > now()
     order by created_at desc limit 1`,
    [normalized, hashToken(code.trim())],
  );
  if (!found.rowCount) return null;
  await db().query("update public.sign_in_codes set consumed_at = now() where id = $1", [found.rows[0].id]);

  const existing = await db().query("select id, email from public.app_users where email = $1", [normalized]);
  let user = existing.rows[0] as SessionUser | undefined;
  if (!user) {
    const created = await db().query(
      "insert into public.app_users (email) values ($1) returning id, email",
      [normalized],
    );
    user = created.rows[0];
    if (!user) throw new Error("Could not create the account");
    await db().query("insert into auth.users (id, email) values ($1, $2) on conflict (id) do nothing", [
      user.id,
      user.email,
    ]);
  }
  if (!user) throw new Error("Could not sign in");

  const token = randomToken();
  await db().query(
    "insert into public.sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '14 days')",
    [user.id, hashToken(token)],
  );
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return user;
}

export async function getUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const result = await db().query(
    `select u.id, u.email
     from public.sessions s
     join public.app_users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [hashToken(token)],
  );
  return result.rows[0] ?? null;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    await db().query("delete from public.sessions where token_hash = $1", [hashToken(token)]);
  }
  jar.delete(COOKIE);
}

export async function requireUser() {
  const user = await getUser();
  if (!user) throw new Error("Sign in required");
  return user;
}
