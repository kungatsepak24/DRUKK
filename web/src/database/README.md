# database — PostgreSQL

- `schema.ts` — every table. Change it, then run `npm run db:generate` to add a migration.
- `migrations/` — the SQL history; applied automatically when the site starts.
- `index.ts` — the connection: embedded PostgreSQL in `web/.data/pglite`, or a server via `DATABASE_URL`.
- `seed.ts` — gives every catalogue piece its price and stock row (never overwrites staff changes).
