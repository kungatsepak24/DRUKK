import { defineConfig } from "drizzle-kit";

/**
 * drizzle-kit, the database tool:
 *   npm run db:generate   writes a new SQL migration into src/database/migrations after a change to src/database/schema.ts
 *   npm run db:studio     opens every table in the browser (Drizzle Studio) — see scripts/db-studio.mjs
 * It reads the same database as the site: DATABASE_URL from .env.local, or the embedded one in .data/pglite.
 */
try {
  process.loadEnvFile(".env.local");
} catch {}
const url = process.env.DATABASE_URL;

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/database/schema.ts",
  out: "./src/database/migrations",
  strict: true,
  verbose: true,
  ...(url ? { dbCredentials: { url } } : { driver: "pglite", dbCredentials: { url: "./.data/pglite" } }),
});
