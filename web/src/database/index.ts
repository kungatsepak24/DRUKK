import "server-only";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { seedCatalogue } from "./seed";

/**
 * One PostgreSQL database for the whole site.
 *
 *  - With DATABASE_URL set (a Postgres server: Docker locally, or Neon / Supabase / RDS in
 *    production) it connects with a pooled client.
 *  - Without it, it runs PostgreSQL embedded in the site itself (PGlite), keeping its files
 *    in web/.data/pglite — nothing to install, same SQL, same schema.
 *
 * On first use in a process it applies any pending migrations (src/database/migrations) and makes sure
 * every catalogue piece has a row, so `npm run dev` always meets an up-to-date database.
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

type Handle = { db: DB; ready: Promise<void>; kind: "postgres" | "embedded" };
const g = globalThis as unknown as { __drukDb?: Handle };

function open(): Handle {
  const migrationsFolder = join(process.cwd(), "src", "database", "migrations");
  const url = process.env.DATABASE_URL;
  if (url) {
    const pool = new Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX ?? 10), connectionTimeoutMillis: 15_000 });
    const db = drizzlePg(pool, { schema });
    return { db: db as unknown as DB, ready: prepare(migrationsFolder), kind: "postgres" };
  }
  const dir = join(process.cwd(), ".data", "pglite");
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzlePglite(client, { schema });
  const ready = migratePglite(db, { migrationsFolder }).then(() => seedCatalogue(db as unknown as DB));
  return { db: db as unknown as DB, ready, kind: "embedded" };
}

/**
 * Migrate and seed a server database once, safely: over a direct connection (DATABASE_URL_UNPOOLED
 * when the host gives one — a connection pooler cannot hold a session lock), under an advisory
 * lock, so when several fresh server instances start at once only one does the work and the
 * others wait for it, then find nothing left to do.
 */
async function prepare(migrationsFolder: string) {
  const t0 = Date.now();
  const step = (what: string) => console.log(`[db] ${what} (${Date.now() - t0} ms)`);
  const direct = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 15_000 });
  step("connecting");
  const client = await direct.connect();
  try {
    // wait at most a minute for another instance that is preparing at the same moment
    await client.query("set lock_timeout = '60s'");
    step("connected; taking the setup lock");
    let locked = false;
    for (let i = 0; i < 60 && !locked; i++) {
      locked = (await client.query<{ ok: boolean }>("select pg_try_advisory_lock(7310421) as ok")).rows[0].ok;
      if (!locked) await new Promise((r) => setTimeout(r, 1000));
    }
    if (!locked) throw new Error("another instance has held the setup lock for over a minute");
    step("locked; migrating");
    const db = drizzlePg(client, { schema });
    await migratePg(db, { migrationsFolder });
    step("migrated; seeding the catalogue");
    await seedCatalogue(db as unknown as DB);
    step("ready");
  } finally {
    await client.query("select pg_advisory_unlock_all()").catch(() => {});
    client.release();
    await direct.end();
  }
}

function handle(): Handle {
  if (!g.__drukDb) {
    const h = open();
    // a failed start is reported once, then retried on the next request
    h.ready.catch((e) => {
      console.error("[db] could not start the database:", e);
      if (g.__drukDb === h) g.__drukDb = undefined;
    });
    g.__drukDb = h;
  }
  return g.__drukDb;
}

/** The database, once it is migrated and seeded. Use this everywhere on the server. */
export async function getDb(): Promise<DB> {
  const h = handle();
  await h.ready;
  return h.db;
}

/**
 * The database for libraries that need an object up front (the sign-in system). Nothing is
 * opened until the first real query — so merely loading the module (a build, a type check)
 * never starts PostgreSQL, and two processes never open the embedded files at once.
 */
export const lazyDb = (): DB =>
  new Proxy({} as DB, {
    get(_t, prop) {
      const db = handle().db as unknown as Record<PropertyKey, unknown>;
      const v = db[prop];
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(db) : v;
    },
    has: (_t, prop) => prop in (handle().db as object),
  });
export const dbReady = () => handle().ready;
export const dbKind = () => handle().kind;
export { schema };
