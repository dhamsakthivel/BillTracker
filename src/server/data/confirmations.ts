import "server-only";
import { db } from "../db";
import { liveHost } from "../live";
import { requireHousehold } from "./households";
import { safeConfirmUrl } from "@/lib/gmail-confirm-url";

export { safeConfirmUrl };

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

export async function closeOpenConfirmations(householdId: string) {
  await db().query(
    `update public.forwarding_confirmations
     set expires_at = now()
     where household_id = $1 and expires_at > now()`,
    [householdId],
  );
}

export async function saveDevConfirmation() {
  if (liveHost()) throw new Error("Not available");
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
