import { readFileSync } from "node:fs";
import pg from "pg";

const url = process.env.DATABASE_URL ?? "postgres://billtracker:billtracker@127.0.0.1:5432/billtracker";
const admin = new pg.Client({ connectionString: url });
await admin.connect();
await admin.query(readFileSync(new URL("../supabase/local/bootstrap.sql", import.meta.url), "utf8"));
await admin.query("create extension if not exists pgcrypto");
await admin.query(readFileSync(new URL("../supabase/migrations/0001_init.sql", import.meta.url), "utf8"));

const a = "11111111-1111-1111-1111-111111111111";
const b = "22222222-2222-2222-2222-222222222222";
await admin.query("delete from public.bills");
await admin.query("delete from public.household_members");
await admin.query("delete from public.households");
await admin.query("delete from auth.users where id in ($1, $2)", [a, b]);
await admin.query("insert into auth.users (id, email) values ($1, 'a@example.com'), ($2, 'b@example.com')", [a, b]);

const houseA = (await admin.query("insert into public.households (name) values ('House A') returning id")).rows[0].id;
const houseB = (await admin.query("insert into public.households (name) values ('House B') returning id")).rows[0].id;
await admin.query("insert into public.household_members (household_id, user_id, role) values ($1, $2, 'owner'), ($3, $4, 'owner')", [houseA, a, houseB, b]);
await admin.query(
  "insert into public.bills (household_id, biller_name, amount_due_cents, currency, due_on) values ($1, 'Hydro A', 1000, 'CAD', '2027-01-10'), ($2, 'Hydro B', 2000, 'CAD', '2027-01-11')",
  [houseA, houseB],
);

await admin.query("grant authenticated to billtracker");
await admin.query("grant usage on schema public, private, auth to authenticated");
await admin.query("grant select on public.households, public.household_members, public.bills to authenticated");

async function asUser(userId, sql, params = []) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query("set role authenticated");
  await client.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
  try {
    return await client.query(sql, params);
  } finally {
    await client.end();
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const seen = await asUser(a, "select biller_name from public.bills order by biller_name");
assert(seen.rows.length === 1 && seen.rows[0].biller_name === "Hydro A", "household A must see only its own bill");

const hidden = await asUser(a, "select id from public.households where id = $1", [houseB]);
assert(hidden.rows.length === 0, "household A must not read household B");

let writeBlocked = false;
try {
  await asUser(a, "insert into public.bills (household_id, biller_name, currency) values ($1, 'Nope', 'CAD')", [houseA]);
} catch {
  writeBlocked = true;
}
assert(writeBlocked, "browser role must not insert bills");

let crossAssignBlocked = false;
try {
  await admin.query(
    "insert into public.bills (household_id, biller_name, currency, assignee_id) values ($1, 'Cross', 'CAD', $2)",
    [houseA, b],
  );
} catch {
  crossAssignBlocked = true;
}
assert(crossAssignBlocked, "a bill cannot be assigned to someone outside the household");

await admin.end();
console.log("rls checks passed");
