import pg from "pg";

const url = process.env.DATABASE_URL ?? "postgres://billtracker:billtracker@127.0.0.1:5432/billtracker";
const client = new pg.Client({ connectionString: url });
await client.connect();

const houseA = (await client.query("insert into public.households (name, stage) values ('House A', 'production') returning id")).rows[0].id;
const houseB = (await client.query("insert into public.households (name, stage) values ('House B', 'production') returning id")).rows[0].id;
await client.query(
  "insert into public.household_members (household_id, user_id, email, role) values ($1, 'user:a', 'a@example.com', 'owner'), ($2, 'user:b', 'b@example.com', 'owner')",
  [houseA, houseB],
);
await client.query(
  "insert into public.bills (household_id, biller_name, amount_due_cents, currency) values ($1, 'Hydro A', 1000, 'CAD'), ($2, 'Hydro B', 2000, 'CAD')",
  [houseA, houseB],
);

const visible = await client.query(
  `select b.biller_name
   from public.bills b
   join public.household_members m on m.household_id = b.household_id
   where m.user_id = $1
   order by b.biller_name`,
  ["user:a"],
);
if (visible.rows.length !== 1 || visible.rows[0].biller_name !== "Hydro A") {
  throw new Error("household A must see only its own bill");
}

let crossAssignBlocked = false;
try {
  await client.query(
    "insert into public.bills (household_id, biller_name, currency, assignee_id) values ($1, 'Cross', 'CAD', 'user:b')",
    [houseA],
  );
} catch {
  crossAssignBlocked = true;
}
if (!crossAssignBlocked) throw new Error("a bill cannot be assigned to someone outside the household");

await client.end();
console.log("household isolation checks passed");
