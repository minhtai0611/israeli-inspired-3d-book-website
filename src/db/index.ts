import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// DATABASE_URL is OPTIONAL. Postgres here is a cache + catalog mirror:
// src/lib/sefaria.ts falls back to a live Sefaria fetch whenever a cache read
// or write fails, and the library/search pages fall back to getIndex() when the
// `books` table is unavailable. Throwing at import time (the previous
// behaviour) made that fallback unreachable — it turned "no database" into a
// module-load crash, which broke `next build` in any environment without
// DATABASE_URL (static export, Cloudflare Pages, a bare `next start`).
// Callers that genuinely need the DB call requireDb(), which still fails fast.
const databaseUrl = process.env.DATABASE_URL ?? null;

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

// DATABASE_URL must be Neon's pooled connection string (-pooler host, PgBouncer on 6543),
// not the direct one — each Vercel Function invocation can spin up its own pool, and direct
// connections exhaust Neon's max_connections under concurrent load. See Neon's connection
// pooling docs (serverless functions = many short-lived connections → use the pooled endpoint).
// `max` is kept low because that limit applies per pool instance, i.e. per warm serverless
// instance, not globally across all of them.
export const pool: Pool | null = databaseUrl
  ? (globalForDb.__arenaNextJsPostgresqlPool ??
    new Pool({
      connectionString: databaseUrl,
      max: 5,
    }))
  : null;

if (pool && process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export type Db = NodePgDatabase;

/** `null` when DATABASE_URL is unset — every caller must handle that case. */
export const db: Db | null = pool ? drizzle(pool) : null;

/**
 * For code paths that cannot work without Postgres (catalog sync, health check,
 * progress sync). Throws instead of returning null so the failure is explicit.
 */
export function requireDb(): Db {
  if (!db) throw new Error("DATABASE_URL is required for this operation");
  return db;
}
