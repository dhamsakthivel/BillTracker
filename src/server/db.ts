import "server-only";
import pg from "pg";
import { cloudflareLive, liveHost } from "./live";
import {
  BILL_CATEGORY_MIGRATION,
  BILL_CATEGORY_SQL,
  GMAIL_CONNECT_MIGRATION,
  GMAIL_CONNECT_SQL,
  ACCOUNTS_MIGRATION,
  ACCOUNTS_SQL,
  BILL_MAIL_MIGRATION,
  BILL_MAIL_SQL,
  INBOUND_MIGRATION,
  INBOUND_SQL,
  INIT_MIGRATION,
  INIT_SQL,
} from "./schema";

export type QueryResult = {
  rows: Record<string, unknown>[];
  rowCount: number;
};

const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbPoolUrl?: string;
  dbLocal?: Promise<import("@electric-sql/pglite").PGlite>;
  dbSchema?: Promise<void>;
};

const requestClients = new WeakMap<object, Promise<pg.Client>>();

async function databaseUrl() {
  const direct = process.env.DATABASE_URL?.trim() ?? "";
  if (direct !== "") return direct;
  if (!cloudflareLive()) return "";
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const env = getCloudflareContext().env as {
      DATABASE_URL?: string;
      HYPERDRIVE?: { connectionString?: string };
    };
    return env.DATABASE_URL?.trim() || env.HYPERDRIVE?.connectionString?.trim() || "";
  } catch {
    return "";
  }
}

export function db() {
  return {
    query: (text: string, params: unknown[] = []) => query(text, params),
    connect: async () => {
      const url = await databaseUrl();
      if (url !== "") {
        await preparePostgres(url);
        if (cloudflareLive()) {
          const client = await openClient(url);
          return {
            query: async (text: string, params: unknown[] = []) => normalize(await client.query(text, params)),
            release: () => {
              void client.end().catch(() => undefined);
            },
          };
        }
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
  const url = await databaseUrl();
  if (url !== "") {
    await preparePostgres(url);
    if (cloudflareLive()) {
      const client = await requestClient(url);
      try {
        return normalize(await client.connection.query(text, params));
      } finally {
        if (client.oneOff) await client.connection.end().catch(() => undefined);
      }
    }
    return normalize(await pool(url).query(text, params));
  }
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (liveHost() && !building) {
    throw new Error("DATABASE_URL is not set");
  }
  return normalize(await (await localDb()).query(text, params));
}

async function openClient(url: string) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

async function requestClient(url: string) {
  let context: { ctx: object } | undefined;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    context = getCloudflareContext();
  } catch {
    context = undefined;
  }
  if (!context) {
    return { connection: await openClient(url), oneOff: true };
  }
  const existing = requestClients.get(context.ctx);
  if (existing) return { connection: await existing, oneOff: false };
  const pending = openClient(url).catch((error: unknown) => {
    requestClients.delete(context.ctx);
    throw error;
  });
  requestClients.set(context.ctx, pending);
  try {
    const { after } = await import("next/server");
    after(async () => {
      requestClients.delete(context.ctx);
      const client = await pending.catch(() => undefined);
      await client?.end().catch(() => undefined);
    });
  } catch {
    requestClients.delete(context.ctx);
    return { connection: await pending, oneOff: true };
  }
  return { connection: await pending, oneOff: false };
}

async function preparePostgres(url: string) {
  if (cloudflareLive() && (process.env.DATABASE_URL?.trim() ?? "") === "") return;
  await ensurePostgres(url);
}

function pool(url: string) {
  if (!cache.dbPool || cache.dbPoolUrl !== url) {
    cache.dbPool = new pg.Pool({ connectionString: url, max: 5 });
    cache.dbPool.on("error", (error) => {
      console.error(error);
    });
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
    const existing = await client.query("select to_regclass('public.households') as households");
    if (!existing.rows[0]?.households) {
      await client.query("begin");
      try {
        await client.query(INIT_SQL);
        await client.query(
          "insert into schema_migrations (name) values ($1) on conflict (name) do nothing",
          [INIT_MIGRATION],
        );
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
    const inbound = await client.query("select to_regclass('public.inbound_emails') as inbound_emails");
    if (!inbound.rows[0]?.inbound_emails) {
      await client.query("begin");
      try {
        await client.query(INBOUND_SQL);
        await client.query(
          "insert into schema_migrations (name) values ($1) on conflict (name) do nothing",
          [INBOUND_MIGRATION],
        );
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
    const billMail = await client.query(
      `select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'bills' and column_name = 'inbound_email_id'`,
    );
    if (!billMail.rowCount) {
      await client.query("begin");
      try {
        await client.query(BILL_MAIL_SQL);
        await client.query(
          "insert into schema_migrations (name) values ($1) on conflict (name) do nothing",
          [BILL_MAIL_MIGRATION],
        );
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
    const category = await client.query(
      `select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'bills' and column_name = 'category'`,
    );
    if (!category.rowCount) {
      await client.query("begin");
      try {
        await client.query(BILL_CATEGORY_SQL);
        await client.query(
          "insert into schema_migrations (name) values ($1) on conflict (name) do nothing",
          [BILL_CATEGORY_MIGRATION],
        );
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
    const gmail = await client.query("select to_regclass('public.gmail_connections') as gmail_connections");
    if (!gmail.rows[0]?.gmail_connections) {
      await client.query("begin");
      try {
        await client.query(GMAIL_CONNECT_SQL);
        await client.query(
          "insert into schema_migrations (name) values ($1) on conflict (name) do nothing",
          [GMAIL_CONNECT_MIGRATION],
        );
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
    const accounts = await client.query("select to_regclass('public.accounts') as accounts");
    if (!accounts.rows[0]?.accounts) {
      await client.query("begin");
      try {
        await client.query(ACCOUNTS_SQL);
        await client.query(
          "insert into schema_migrations (name) values ($1) on conflict (name) do nothing",
          [ACCOUNTS_MIGRATION],
        );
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
  const { PGlite } = await import("@electric-sql/pglite");
  const local = new PGlite(process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    const existing = await local.query<{ households: string | null }>("select to_regclass('public.households') as households");
    if (!existing.rows[0]?.households) {
      await local.exec(INIT_SQL);
    }
    const inbound = await local.query<{ inbound_emails: string | null }>(
      "select to_regclass('public.inbound_emails') as inbound_emails",
    );
    if (!inbound.rows[0]?.inbound_emails) {
      await local.exec(INBOUND_SQL);
    }
    const billMail = await local.query<{ inbound_email_id: string | null }>(
      `select column_name as inbound_email_id from information_schema.columns
       where table_schema = 'public' and table_name = 'bills' and column_name = 'inbound_email_id'`,
    );
    if (!billMail.rows[0]?.inbound_email_id) {
      await local.exec(BILL_MAIL_SQL);
    }
    const category = await local.query<{ category: string | null }>(
      `select column_name as category from information_schema.columns
       where table_schema = 'public' and table_name = 'bills' and column_name = 'category'`,
    );
    if (!category.rows[0]?.category) {
      await local.exec(BILL_CATEGORY_SQL);
    }
    const gmail = await local.query<{ gmail_connections: string | null }>(
      "select to_regclass('public.gmail_connections') as gmail_connections",
    );
    if (!gmail.rows[0]?.gmail_connections) {
      await local.exec(GMAIL_CONNECT_SQL);
    }
    const accounts = await local.query<{ accounts: string | null }>(
      "select to_regclass('public.accounts') as accounts",
    );
    if (!accounts.rows[0]?.accounts) {
      await local.exec(ACCOUNTS_SQL);
    }
    return local;
  } catch (error) {
    await local.close().catch(() => undefined);
    throw error;
  }
}
