import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { INIT_SQL } from "../src/server/schema";

test("embedded schema matches the published migration", async () => {
  const file = await readFile("migrations/001_init.sql", "utf8");
  expect(INIT_SQL.trim()).toBe(file.trim());
});
