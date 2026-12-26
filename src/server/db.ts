import "server-only";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { INIT_MIGRATION, INIT_SQL } from "./schema";

export type QueryResult = {
  rows: Record<string, unknown>[];
  rowCount: number;
};

const published = () => (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbPoolUrl?: string;
  dbLocal?: Promise<PGlite>;
  dbSchema?: Promise<void>;
};

function databaseUrl() {
  return process.env.DATABASE_URL?.trim() ?? "";
}

export function db() {
  return {
    query: (text: string, params: unknown[] = []) => query(text, params),
    connect: async () => {
      const url = databaseUrl();
      if (url !== "") {
        await ensurePostgres(url);
        const client = await pool(url).connect();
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
  const url = databaseUrl();
  if (url !== "") {
    await ensurePostgres(url);
    return normalize(await pool(url).query(text, params));
  }
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published() && !building) {
    throw new Error("DATABASE_URL is not set");
  }
  return normalize(await (await localDb()).query(text, params));
}

function pool(url: string) {
  if (!cache.dbPool || cache.dbPoolUrl !== url) {
    cache.dbPool = new pg.Pool({ connectionString: url, max: 5 });
    cache.dbPoolUrl = url;
  }
  return cache.dbPool;
}

async function ensurePostgres(url: string) {
  cache.dbSchema ??= applyPostgresMigrations(url).catch((error: unknown) => {
    cache.dbSchema = undefined;
    throw error;
  });
  return cache.dbSchema;
}

async function migrationClient(url: string) {
  const direct = process.env.DATABASE_URL_UNPOOLED?.trim() ?? "";
  if (direct !== "" && direct !== url) {
    const client = new pg.Client({ connectionString: direct });
    try {
      await client.connect();
      return client;
    } catch {
      await client.end().catch(() => undefined);
    }
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

async function applyPostgresMigrations(url: string) {
  const client = await migrationClient(url);
  try {
    await client.query("set lock_timeout = '60s'");
    await client.query("select pg_advisory_lock(7272741)");
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const done = new Set((await client.query("select name from schema_migrations")).rows.map((row) => row.name));
    if (!done.has(INIT_MIGRATION)) {
      await client.query("begin");
      try {
        await client.query(INIT_SQL);
        await client.query("insert into schema_migrations (name) values ($1)", [INIT_MIGRATION]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    await client.query("select pg_advisory_unlock(7272741)").catch(() => undefined);
    await client.end();
  }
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
    if (!done.has(INIT_MIGRATION)) {
      await local.transaction(async (tx) => {
        await tx.exec(INIT_SQL);
        await tx.query("insert into schema_migrations (name) values ($1)", [INIT_MIGRATION]);
      });
    }
    return local;
  } catch (error) {
    await local.close().catch(() => undefined);
    throw error;
  }
}
