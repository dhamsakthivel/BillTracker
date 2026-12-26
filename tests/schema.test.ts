import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { INBOUND_SQL, INIT_SQL } from "../src/server/schema";

test("embedded schema matches the published migration", async () => {
  const file = await readFile("migrations/001_init.sql", "utf8");
  expect(INIT_SQL.trim()).toBe(file.trim());
});

test("inbound schema matches the published migration", async () => {
  const file = await readFile("migrations/002_inbound.sql", "utf8");
  expect(INBOUND_SQL.trim()).toBe(file.trim());
});
