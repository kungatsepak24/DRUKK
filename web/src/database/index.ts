import "server-only";
import { join } from "node:path";
import { mkdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { seedCatalogue } from "./seed";
import { PRODUCTS } from "@/shared/catalog";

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
 * Make a server database ready: migrated and seeded.
 *
 * Almost always there is nothing to do, and that is checked without any lock: every migration is
 * recorded and every catalogue piece has a row. Only when there is work (a new database, or a
 * deploy with a new migration or piece) does one instance take an advisory lock and do it, over a
 * direct connection (DATABASE_URL_UNPOOLED — a pooler cannot hold a session lock).
 *
 * Serverless instances can be frozen mid-request and keep their connection open, so a lock may be
 * left held by a connection that is doing nothing. After a short wait, a holder that has sat idle
 * is closed and the lock taken over; a holder that is actually working is waited for.
 */
const SETUP_LOCK = 7310421;
async function prepare(migrationsFolder: string) {
  const t0 = Date.now();
  const step = (what: string) => console.log(`[db] ${what} (${Date.now() - t0} ms)`);
  const direct = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 15_000 });
  const client = await direct.connect();
  const wanted = (JSON.parse(readFileSync(join(migrationsFolder, "meta", "_journal.json"), "utf8")) as { entries: unknown[] }).entries.length;
  const upToDate = async () => {
    try {
      const m = await client.query<{ n: number }>("select count(*)::int as n from drizzle.__drizzle_migrations");
      if (m.rows[0].n < wanted) return false;
      const p = await client.query<{ n: number }>("select count(*)::int as n from product where slug = any($1)", [PRODUCTS.map((x) => x.slug)]);
      return p.rows[0].n >= PRODUCTS.length;
    } catch {
      return false; // no tables yet
    }
  };
  let locked = false;
  try {
    if (await upToDate()) return step("ready, nothing to do");
    step("work to do; taking the setup lock");
    for (let i = 0; i < 90 && !locked; i++) {
      locked = (await client.query<{ ok: boolean }>("select pg_try_advisory_lock($1) as ok", [SETUP_LOCK])).rows[0].ok;
      if (locked) break;
      if (i >= 10) {
        // a holder idle for over 30 s is a frozen instance: close it (a working holder is "active" or mid-transaction)
        const k = await client.query(
          `select pg_terminate_backend(a.pid) from pg_locks l join pg_stat_activity a on a.pid = l.pid
           where l.locktype = 'advisory' and l.objid = $1 and l.granted and a.pid <> pg_backend_pid()
             and a.state = 'idle' and a.state_change < now() - interval '30 seconds'`,
          [SETUP_LOCK],
        );
        if (k.rowCount) step(`closed ${k.rowCount} stale holder(s) of the setup lock`);
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (!locked) throw new Error("the database setup lock stayed busy for 90 s");
    if (await upToDate()) return step("ready (another instance did the work)");
    step("migrating");
    const db = drizzlePg(client, { schema });
    await migratePg(db, { migrationsFolder });
    step("seeding the catalogue");
    await seedCatalogue(db as unknown as DB);
    step("ready");
  } finally {
    if (locked) await client.query("select pg_advisory_unlock($1)", [SETUP_LOCK]).catch(() => {});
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
