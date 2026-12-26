import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { BILL_MAIL_SQL, INBOUND_SQL, INIT_SQL } from "../src/server/schema";

test("embedded schema matches the published migration", async () => {
  const file = await readFile("migrations/001_init.sql", "utf8");
  expect(INIT_SQL.trim()).toBe(file.trim());
});

test("inbound schema matches the published migration", async () => {
  const file = await readFile("migrations/002_inbound.sql", "utf8");
  expect(INBOUND_SQL.trim()).toBe(file.trim());
});

test("bill mail schema matches the published migration", async () => {
  const file = await readFile("migrations/003_bill_mail.sql", "utf8");
  expect(BILL_MAIL_SQL.trim()).toBe(file.trim());
});
