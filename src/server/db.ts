import "server-only";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

export type QueryResult = {
  rows: Record<string, unknown>[];
  rowCount: number;
};

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
const cache = globalThis as unknown as { dbPool?: pg.Pool; dbLocal?: Promise<PGlite> };

export function db() {
  return {
    query: (text: string, params: unknown[] = []) => query(text, params),
    connect: async () => {
      if (databaseUrl !== "") {
        cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
        const client = await cache.dbPool.connect();
        return {
          query: async (text: string, params: unknown[] = []) => normalize(await client.query(text, params)),
          release: () => client.release(),
        };
      }
      const local = await localDb();
      return {
        query: async (text: string, params: unknown[] = []) => normalize(await local.query(text, params)),
        release: () => undefined,
      };
    },
  };
}

async function query(text: string, params: unknown[]): Promise<QueryResult> {
  if (databaseUrl !== "") {
    cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return normalize(await cache.dbPool.query(text, params));
  }
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published && !building) {
    throw new Error("DATABASE_URL is not set");
  }
  return normalize(await (await localDb()).query(text, params));
}

function normalize(result: { rows: unknown[]; rowCount?: number | null; affectedRows?: number }): QueryResult {
  return {
    rows: result.rows as Record<string, unknown>[],
    rowCount: result.rowCount ?? result.affectedRows ?? result.rows.length,
  };
}

async function localDb() {
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return cache.dbLocal;
}

async function startLocal() {
  const local = new PGlite(process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    await local.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await local.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name),
    );
    const files = (await readdir("migrations").catch(() => [])).filter((file) => file.endsWith(".sql")).sort();
    for (const file of files.filter((name) => !done.has(name))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await local.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return local;
  } catch (error) {
    await local.close().catch(() => undefined);
    throw error;
  }
}
