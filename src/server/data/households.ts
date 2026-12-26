import "server-only";
import { z } from "zod";
import { db } from "../db";
import { hashToken, inboundLocalPart, randomToken } from "../crypto";
import { requireUser } from "../auth";

const householdSchema = z.object({
  name: z.string().trim().min(1).max(80),
  timezone: z.string().trim().min(1).max(64).default("America/Halifax"),
});

export async function getMembership() {
  const user = await requireUser();
  const result = await db().query(
    `select h.id, h.name, h.timezone, m.role
     from public.household_members m
     join public.households h on h.id = m.household_id
     where m.user_id = $1
     order by h.created_at
     limit 1`,
    [user.id],
  );
  return result.rows[0] as { id: string; name: string; timezone: string; role: string } | undefined;
}

export async function requireHousehold() {
  const membership = await getMembership();
  if (!membership) throw new Error("Create a household first");
  return membership;
}

export async function createHousehold(input: unknown) {
  const user = await requireUser();
  const data = householdSchema.parse(input);
  const client = await db().connect();
  try {
    await client.query("begin");
    const household = await client.query(
      "insert into public.households (name, timezone) values ($1, $2) returning id, name, timezone",
      [data.name, data.timezone],
    );
    await client.query(
      "insert into public.household_members (household_id, user_id, role) values ($1, $2, 'owner')",
      [household.rows[0].id, user.id],
    );
    const localPart = inboundLocalPart();
    await client.query(
      "insert into public.inbound_addresses (household_id, local_part) values ($1, $2)",
      [household.rows[0].id, localPart],
    );
    await client.query(
      "insert into public.audit_log (household_id, actor_id, action, entity, entity_id) values ($1, $2, 'create', 'household', $1)",
      [household.rows[0].id, user.id],
    );
    await client.query("commit");
    return { ...household.rows[0], localPart };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function listMembers() {
  const household = await requireHousehold();
  const result = await db().query(
    `select u.id, u.email, m.role
     from public.household_members m
     join public.app_users u on u.id = m.user_id
     where m.household_id = $1
     order by m.role, u.email`,
    [household.id],
  );
  return result.rows as { id: string; email: string; role: string }[];
}

export async function inviteMember(email: string) {
  await requireUser();
  const household = await requireHousehold();
  if (household.role !== "owner") throw new Error("Only the owner can invite");
  const normalized = z.string().email().parse(email.trim().toLowerCase());
  const token = randomToken();
  await db().query(
    `insert into public.invites (household_id, email, token_hash, expires_at)
     values ($1, $2, $3, now() + interval '7 days')`,
    [household.id, normalized, hashToken(token)],
  );
  return { token, email: normalized };
}

export async function acceptInvite(token: string) {
  const user = await requireUser();
  const invite = await db().query(
    `select id, household_id, email from public.invites
     where token_hash = $1 and accepted_at is null and expires_at > now()`,
    [hashToken(token)],
  );
  if (!invite.rowCount) throw new Error("This invite is no longer valid");
  if (invite.rows[0].email !== user.email) throw new Error("Sign in with the invited email");
  await db().query(
    `insert into public.household_members (household_id, user_id, role)
     values ($1, $2, 'member')
     on conflict do nothing`,
    [invite.rows[0].household_id, user.id],
  );
  await db().query("update public.invites set accepted_at = now() where id = $1", [invite.rows[0].id]);
}

export async function activeAddress() {
  const household = await requireHousehold();
  const result = await db().query(
    `select local_part from public.inbound_addresses
     where household_id = $1 and active = true
     order by created_at desc limit 1`,
    [household.id],
  );
  return result.rows[0]?.local_part as string | undefined;
}

export async function replaceAddress() {
  const user = await requireUser();
  const household = await requireHousehold();
  if (household.role !== "owner") throw new Error("Only the owner can replace the address");
  const localPart = inboundLocalPart();
  await db().query(
    "update public.inbound_addresses set active = false, retired_at = now() where household_id = $1 and active = true",
    [household.id],
  );
  await db().query(
    "insert into public.inbound_addresses (household_id, local_part) values ($1, $2)",
    [household.id, localPart],
  );
  await db().query(
    "insert into public.audit_log (household_id, actor_id, action, entity) values ($1, $2, 'replace_address', 'inbound_address')",
    [household.id, user.id],
  );
  return localPart;
}
