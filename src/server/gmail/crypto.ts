import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { db } from "../db";

async function tokenKey() {
  const existing = await db().query("select value from public.app_keys where name = 'gmail_token'");
  if (existing.rows[0]?.value) return Buffer.from(String(existing.rows[0].value), "base64");
  const created = randomBytes(32).toString("base64");
  await db().query(
    "insert into public.app_keys (name, value) values ('gmail_token', $1) on conflict (name) do nothing",
    [created],
  );
  const saved = await db().query("select value from public.app_keys where name = 'gmail_token'");
  return Buffer.from(String(saved.rows[0].value), "base64");
}

export async function encryptSecret(value: string) {
  const key = await tokenKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export async function decryptSecret(value: string) {
  const key = await tokenKey();
  const raw = Buffer.from(value, "base64");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const encrypted = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}
