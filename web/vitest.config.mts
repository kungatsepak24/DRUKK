import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Automated tests: `npm test`. They run against a real PostgreSQL held in memory (PGlite),
 * so the order rules are checked exactly as the site runs them — and nothing touches the
 * shop's own database in .data/.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // "server-only" guards server files inside Next.js; in tests there is no browser to guard against
      "server-only": fileURLToPath(new URL("./tests/support/empty.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
