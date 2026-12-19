# backend — the rules and the guards (server only)

- `actions/` — the front door the screens call. Each one checks who is asking, then calls a service.
- `services/` — the business rules (orders, stock, accounts) as plain functions; tested in `web/tests`.
- `auth/` — sign-in and sessions; `session.ts` answers "who is asking?".
- `messaging/` — SMS and email (and the development outbox).
- `validation.ts` — every input checked before it reaches the database.
