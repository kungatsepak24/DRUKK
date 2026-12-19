import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Besides the usual Next.js rules, these keep the architecture honest (see ARCHITECTURE.md):
 *
 *   app/       → may use everything (it only puts pages together)
 *   frontend/  → may use shared/ and the backend's front door (backend/actions), never the database
 *   backend/   → may use database/ and shared/, never frontend/
 *   database/  → may use shared/ only
 *   shared/    → stands alone (plain data and rules, safe on both sides)
 */
const layer = (files, patterns) => ({ files, rules: { "no-restricted-imports": ["error", { patterns }] } });

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  layer(
    ["src/frontend/**/*.{ts,tsx}"],
    [
      { group: ["@/database", "@/database/*"], message: "The browser never talks to the database. Call a backend action (src/backend/actions) instead." },
      { group: ["@/backend/*", "!@/backend/actions", "!@/backend/actions/*"], message: "From the frontend, only src/backend/actions may be used — they are the server's front door." },
    ],
  ),
  layer(["src/backend/**/*.ts"], [{ group: ["@/frontend", "@/frontend/*"], message: "Server code must not depend on screens. Move shared rules to src/shared." }]),
  layer(["src/database/**/*.ts"], [{ group: ["@/frontend", "@/frontend/*", "@/backend", "@/backend/*"], message: "The database layer only knows its tables and src/shared." }]),
  layer(["src/shared/**/*.ts"], [{ group: ["@/frontend", "@/frontend/*", "@/backend", "@/backend/*", "@/database", "@/database/*"], message: "src/shared must stand alone — it is used on both sides." }]),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
