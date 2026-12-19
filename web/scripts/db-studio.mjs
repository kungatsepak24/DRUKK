/**
 * npm run db:studio — opens the shop's database in the browser (Drizzle Studio): every table,
 * every row; search, sort, edit. Open https://local.drizzle.studio once it says it is ready.
 *
 * The embedded database (web/.data/pglite) can be opened by only one program at a time, so
 * the website must be stopped first (Ctrl+C in its terminal) and started again afterwards.
 * With a PostgreSQL server (DATABASE_URL in .env.local) both can run together.
 */
import { spawn } from "node:child_process";

try {
  process.loadEnvFile(".env.local");
} catch {}

if (!process.env.DATABASE_URL) {
  const siteIsUp = await fetch("http://localhost:3000/api/health", { signal: AbortSignal.timeout(1500) }).then(
    () => true,
    () => false,
  );
  if (siteIsUp) {
    console.error("\n  The website is running, and it holds the embedded database.");
    console.error("  Stop it first (Ctrl+C in its terminal), then run  npm run db:studio  again.\n");
    process.exit(1);
  }
}

console.log("\n  Opening Drizzle Studio → https://local.drizzle.studio");
console.log("  When you are done: Ctrl+C here, then start the website again with  npm run dev\n");
spawn("npx drizzle-kit studio", { stdio: "inherit", shell: true }).on("exit", (code) => process.exit(code ?? 0));
