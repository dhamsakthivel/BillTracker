import { readFileSync } from "node:fs";
import pg from "pg";

const url = process.env.DATABASE_URL ?? "postgres://billtracker:billtracker@127.0.0.1:5432/billtracker";
const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query(readFileSync(new URL("../supabase/local/bootstrap.sql", import.meta.url), "utf8"));
await client.query("create extension if not exists pgcrypto");
await client.query(readFileSync(new URL("../supabase/migrations/0001_init.sql", import.meta.url), "utf8"));
await client.end();
console.log("migrated");
