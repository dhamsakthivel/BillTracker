import "server-only";
import pg from "pg";

const globalForDb = globalThis as unknown as { pool?: pg.Pool };

export function db() {
  if (!globalForDb.pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    globalForDb.pool = new pg.Pool({ connectionString, max: 5 });
  }
  return globalForDb.pool;
}
