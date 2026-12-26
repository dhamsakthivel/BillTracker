import "server-only";
import { db } from "../db";
import { requireHousehold } from "./households";

export async function openConfirmation() {
  const household = await requireHousehold();
  if (household.role !== "owner") return null;
  const result = await db().query(
    `select confirm_url, confirmation_code
     from public.forwarding_confirmations
     where household_id = $1 and expires_at > now()
     order by created_at desc limit 1`,
    [household.id],
  );
  const row = result.rows[0] as { confirm_url: string; confirmation_code: string | null } | undefined;
  if (!row) {
    const expired = await db().query(
      `select 1 from public.forwarding_confirmations
       where household_id = $1
       limit 1`,
      [household.id],
    );
    return expired.rowCount ? { expired: true as const } : undefined;
  }
  const confirmUrl = safeConfirmUrl(row.confirm_url);
  if (!confirmUrl) {
    const expired = await db().query(
      `select 1 from public.forwarding_confirmations
       where household_id = $1
       limit 1`,
      [household.id],
    );
    return expired.rowCount ? { expired: true as const } : undefined;
  }
  return { confirm_url: confirmUrl, confirmation_code: row.confirmation_code, expired: false as const };
}

export function safeConfirmUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.hostname !== "mail-settings.google.com" && url.hostname !== "mail.google.com") return null;
    if (!url.pathname.startsWith("/mail/vf-") || url.pathname === "/mail/vf-") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export async function saveDevConfirmation() {
  if ((process.env.CURSOR_APP_ID?.trim() ?? "") !== "") throw new Error("Not available");
  const household = await requireHousehold();
  if (household.role !== "owner") throw new Error("Only the owner can confirm forwarding");
  await db().query(
    `insert into public.forwarding_confirmations (household_id, confirm_url, confirmation_code, expires_at)
     values ($1, $2, $3, now() + interval '1 hour')`,
    [
      household.id,
      "https://mail-settings.google.com/mail/vf-example",
      "482917365",
    ],
  );
}
