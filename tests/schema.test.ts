import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import {
  ACCOUNTS_SQL,
  BILL_CATEGORY_SQL,
  BILL_MAIL_SQL,
  GMAIL_CONNECT_SQL,
  INBOUND_SQL,
  INIT_SQL,
} from "../src/server/schema";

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

test("bill category schema matches the published migration", async () => {
  const file = await readFile("migrations/004_bill_category.sql", "utf8");
  expect(BILL_CATEGORY_SQL.trim()).toBe(file.trim());
});

test("gmail connect schema matches the published migration", async () => {
  const file = await readFile("migrations/005_gmail_connect.sql", "utf8");
  expect(GMAIL_CONNECT_SQL.trim()).toBe(file.trim());
});

test("accounts schema matches the published migration", async () => {
  const file = await readFile("migrations/006_accounts.sql", "utf8");
  expect(ACCOUNTS_SQL.trim()).toBe(file.trim());
});
