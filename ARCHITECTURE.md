# How DRUK is built — where everything lives

The whole website is one Next.js app in `web/`. Inside `web/src` it is split into five layers, each with one job.
The arrows show who may call whom. A lint rule (`npm --prefix web run lint`) refuses any other direction, so the layout stays clean.

```
  Customer's phone or computer
            │  opens a page, taps a button
            ▼
  ┌──────────────────────────────────────────────────────────────────────────┐
  │ src/app        THE ADDRESSES — one folder per URL (/collection, /checkout, │
  │                /admin, /api/…). Thin: it only puts pages together.        │
  └───────────────┬──────────────────────────────────────────────────────────┘
                  │ shows
                  ▼
  ┌──────────────────────────────────────────────────────────────────────────┐
  │ src/frontend   WHAT PEOPLE SEE — screens, buttons, forms, animations,    │
  │                the bag in the browser, the languages.                    │
  └───────────────┬──────────────────────────────────────────────────────────┘
                  │ calls only the server's front door (backend/actions)
                  ▼
  ┌──────────────────────────────────────────────────────────────────────────┐
  │ src/backend    THE RULES AND THE GUARDS — runs only on the server.       │
  │   actions/     the front door: checks who is asking, then calls…         │
  │   services/    …the business rules (orders, stock, accounts) — tested    │
  │   auth/        sign-in (phone code, email + password), sessions, staff   │
  │   messaging/   SMS and email (and the development outbox)                │
  └───────────────┬──────────────────────────────────────────────────────────┘
                  │ reads and writes
                  ▼
  ┌──────────────────────────────────────────────────────────────────────────┐
  │ src/database   POSTGRESQL — the tables, the connection, the history of   │
  │                every change to the tables (migrations).                  │
  └──────────────────────────────────────────────────────────────────────────┘

  src/shared       PLAIN FACTS used by every layer above: the catalogue's words,
                   price rules, phone format, Indian states, order statuses.
```

## The folders

```
druk/
├── README.md              start here — run the site, add media, accounts and the back office
├── ARCHITECTURE.md        this map
└── web/                   THE WEBSITE
    ├── src/
    │   ├── app/           ── URLs ──────────────────────────────────────────────────
    │   │   ├── page.tsx                 home (opening, film, story, edits, categories, strip)
    │   │   ├── layout.tsx               the frame around every page (fonts, header, providers)
    │   │   ├── collection/              /collection — every piece, with filters
    │   │   ├── product/[slug]/          /product/rajmahal-emerald … one page per piece
    │   │   ├── wishlist/                /wishlist
    │   │   ├── checkout/                /checkout
    │   │   ├── account/                 /account (sign-in or the customer's own room),
    │   │   │   ├── orders/[number]/     /account/orders/DR-10001 — one order and its journey
    │   │   │   └── reset-password/      the page the "forgot password" email links to
    │   │   ├── admin/                   /admin — the back office (staff only): overview,
    │   │   │                            orders, products, customers, activity
    │   │   ├── api/
    │   │   │   ├── auth/[...all]/       every sign-in request (handled by Better Auth)
    │   │   │   ├── catalog/             today's prices and stock, read by the storefront
    │   │   │   ├── health/              "is the site and its database up?"
    │   │   │   └── dev/outbox/          development only: codes and emails not really sent
    │   │   ├── dev/outbox/              development only: the outbox page
    │   │   └── icon.png, favicon.ico, apple-icon.png, opengraph-image.jpg   the crest as icons
    │   │
    │   ├── frontend/      ── WHAT PEOPLE SEE ───────────────────────────────────────
    │   │   ├── components/
    │   │   │   ├── home/                the six shots of the home page + the silk opening
    │   │   │   ├── collection/          the collection page
    │   │   │   ├── product/             a product page, a product tile
    │   │   │   ├── wishlist/            the wishlist page
    │   │   │   ├── checkout/            the checkout
    │   │   │   ├── account/             sign-in, the account room, address
    │   │   │   │                        forms, password reset, cancel-order, bag syncing
    │   │   │   ├── admin/               the back office screens
    │   │   │   ├── chrome/              header, footer, bag drawer, page curtain, music
    │   │   │   ├── brand/               the logo and crest
    │   │   │   ├── media/               shows a generated image/film (or its labelled slot)
        │   │   │   ├── ui/                  form fields and buttons used everywhere
    │   │   │   └── dev/                 the development outbox screen
    │   │   ├── state/                   what the browser remembers: bag & wishlist (shop),
    │   │   │                            live prices (live), the opening (experience)
    │   │   ├── providers/               smooth scrolling and page-level set-up
    │   │   ├── styles/globals.css       colours, fonts, the palace "rooms" and jaali pattern
    │   │   ├── i18n.ts                  the languages (English; Tibetan to come)
    │   │   └── auth-client.ts           the browser side of sign-in
    │   │
    │   ├── backend/       ── RULES & GUARDS (server only) ──────────────────────────
    │   │   ├── actions/                 THE FRONT DOOR — what the screens may call
    │   │   │   ├── account.ts           account page: addresses, orders, delete
    │   │   │   ├── cart.ts              keep the bag and wishlist on the server
    │   │   │   ├── orders.ts            place an order, cancel my order
    │   │   │   ├── admin.ts             back office (staff only)
    │   │   │   └── newsletter.ts        the footer's subscribe
    │   │   ├── services/                THE RULES — plain functions, covered by tests
    │   │   │   ├── orders.ts            prices, stock, the parcel's path, cancellations, her order list
    │   │   │   ├── notifications.ts     her SMS + email at every step of the order (queued, sent, retried)
    │   │   │   ├── products.ts          pieces added in the back office: save, edit, find, their web address
    │   │   │   └── account.ts           deleting an account, the newsletter list
    │   │   ├── auth/
    │   │   │   ├── auth.ts              sign-in settings: phone codes, passwords, 60-day sessions, rate limits
    │   │   │   └── session.ts           "who is asking?" — and the staff list from settings
    │   │   ├── messaging/               SMS (MSG91/Twilio) and email (Resend); the dev outbox; dispatch.ts sends right after a change
    │   │   ├── storage/photos.ts        uploaded product photos: checked, resized to WebP, kept in .data/uploads
    │   │   ├── validation.ts            every form checked before it touches the database
    │   │   ├── result.ts                how the server answers: data, or a readable message
    │   │   └── rate-limit.ts            a limit for public forms
    │   │
    │   ├── database/      ── POSTGRESQL ─────────────────────────────────────────────
    │   │   ├── schema.ts                every table, column, rule and index
    │   │   ├── index.ts                 the connection (embedded locally, or DATABASE_URL)
    │   │   ├── seed.ts                  gives every catalogue piece its price and stock row
    │   │   └── migrations/              the SQL history of the tables (made by db:generate)
    │   │
    │   └── shared/        ── PLAIN FACTS (safe anywhere) ────────────────────────────
    │       ├── catalog.ts               the catalogue's shape: collections (Winter · Summer · Culture), types, colours, sizes
    │       ├── pricing.ts               shipping, stitching, gift wrap
    │       ├── orders.ts                order statuses, their path, labels
    │       ├── bag.ts                   the shape of a line in the bag
    │       ├── phone.ts                 Indian mobile numbers, one format
    │       ├── india.ts                 states, PIN codes
    │       ├── site.ts                  the shop's name, WhatsApp, Instagram, email (empty ones stay hidden)
    │       ├── opening.ts               the once-per-visit opening
    │       └── assets/                  the list of every generated image/film and its file
    │
    ├── tests/             automated tests — `npm --prefix web test` (real PostgreSQL in memory)
    ├── public/media/      processed images and films, served as they are
    ├── media-raw/         the images and films you generate, before processing
    ├── scripts/           druk-media.mjs (npm run media:druk) · db-studio.mjs (npm run db:studio)
    ├── .data/             the local database files (made on first run — back this up)
    ├── .env.local         your settings and secrets (never share or commit)
    ├── .env.example       every setting, explained, without secrets
    ├── docker-compose.yml optional: a full PostgreSQL server
    └── next.config.ts · drizzle.config.ts · vitest.config.mts · eslint.config.mjs · tsconfig.json   tool settings
```

## One order, step by step

1. On `/checkout` (`app/checkout` → `frontend/components/checkout/CheckoutView.tsx`) she presses **Place order**.
2. The screen calls `placeOrder` in `backend/actions/orders.ts` — the front door. It asks `backend/auth/session.ts` who she is (from her session cookie).
3. The action hands over to `backend/services/orders.ts`, which, in one database transaction: checks the form (`backend/validation.ts`), prices every piece from the `product` table, takes the stock only if there is enough, and writes `order`, `order_item` and `order_event` (`database/schema.ts`).
4. In that same transaction `backend/services/notifications.ts` writes her "thank you" SMS and email into the `order_message` table — so a message can never be lost, and never exists for an order that failed.
5. The action answers with the order number (the screen opens `/account/orders/DR-…`), and only then `backend/messaging/dispatch.ts` sends the waiting messages — she never waits for the SMS company.
6. Staff move it on in `/admin` → Orders: Confirm → Packed → Shipped (with a tracking link) → **Out for delivery** → Delivered. Each step goes through the same service, writes the audit log, and queues her SMS/email for that step (packing is not announced; staff notes are never sent to her).
7. A message that fails (the SMS company is down, say) is kept and tried again after 2, 4, 8 and 16 minutes — whenever the next order arrives, a status changes, or staff open the back office. Staff see every message and whether it was sent on the order itself.

## Running the shop

**The back office** — `http://localhost:3000/admin`
1. Put your mobile number in `web/.env.local`: `STAFF_PHONES=+91XXXXXXXXXX` (several people: separate with commas; or use `STAFF_EMAILS=`).
2. Restart the site, then sign in on `/account` with that number as usual. Your account shows **Open the back office**.
3. There: today's and this month's sales, orders waiting, low stock (Overview) · every order, its pieces, messages and next step (Orders) · prices, stock and on/off for each piece (Products) · customers and what they have spent (Customers) · who changed what (Activity).

**The raw data** — every table, every row: `npm --prefix web run db:studio`, then open https://local.drizzle.studio.
The embedded database can be opened by one program at a time, so stop the site first (Ctrl+C) and start it again afterwards (the command refuses to run while the site is up). Edit rows there only when you know what they do — the back office is the safe place for daily work, because it checks every rule and keeps the audit log.

**Orders** — every order's next steps are buttons on its own line in Orders (Confirm · Mark packed · Mark shipped · Out for delivery · Mark delivered · Cancel); open an order for its pieces, measurements, a tracking link or a note.

**Adding a piece** — back office → Products → **+ Add a new piece**: drop in the photos (straight from the phone is fine; they are turned upright, resized and compressed), tap what it is, its main colour and occasions, type the name, price, stock and a sentence about it, and press **Add to the shop**. It is in the collection at once, with its own page at `/product/<name>`. **Edit** changes any piece — the launch pieces too (new photos replace the generated one). "On sale" off shows it as sold out; **Delete** takes it out of the shop, bags and wishlists (old orders keep it; "Deleted pieces" at the bottom restores it).

**Backups** — the whole database and every uploaded photo are in the folder `web/.data/` (`pglite/` and `uploads/`). Copy it somewhere safe while the site is stopped.

## Typography

Chosen from Butterick's [*Practical Typography*](https://practicaltypography.com/summary-of-key-rules.html) (text sizes), the fonts' own pages, and design articles on luxury-fashion type:

| Role | Face | Why |
|---|---|---|
| Headlines | **Archivo**, at its widest (width axis) and heavy, never italic | A wide grotesk reads as contemporary streetwear and holds up large and small. |
| Reading text and interface | **Inter** | Built for screens; clear at every size. |
| Editorial voice (story quotes) | **Instrument Serif** | A contrast to the grotesk for the few lines that should feel written. |
| Tibetan (འབྲུག now; the Tibetan site later) | **Noto Serif Tibetan** | Google's Tibetan face, loaded only when Tibetan is on the page. (Noto Sans Tibetan is not available through `next/font` in this Next.js version.) |

## How it holds up under traffic

- **One process, many customers.** Next.js serves every page and every action; pages that never change (the collection, the products) are built ahead of time and sent as files, so most visits never touch the database.
- **The database is the referee.** Every order is one transaction. Stock is taken with a guarded update (`stock >= qty`), so two customers can never buy the same last piece; a double-tapped button is caught by the checkout's one-time key; prices always come from the database, never the browser.
- **Limits.** Sign-in codes: 3 a minute per number and per address, counted in the database; the newsletter: 5 a minute per address. Sessions last 60 days, so regulars rarely sign in at all.
- **Slow things happen after the answer.** SMS and email go out after the page has replied, from a queue that survives failures.
- **Where it stops.** The embedded database lives inside the site's one process — ideal for building and for one shop computer, not for a public website with many visitors. For launch, set `DATABASE_URL` to a real PostgreSQL server (a managed one such as Neon or Supabase, or `docker compose up -d` with the included `docker-compose.yml`) — the same tables and migrations, nothing else changes. The site itself then runs on a host such as Vercel, which adds copies of it automatically as traffic grows.
- **Docker / Kubernetes.** Not used to run the site today: on one computer with no hosting budget they would add work without adding safety. Docker appears only as the optional `docker-compose.yml` for a local PostgreSQL server. Kubernetes is for companies running many services across many machines; a boutique does not need it — a managed host plus a managed database gives the same "grows with traffic" without anyone looking after servers.

## I want to change…

| What | Where |
|---|---|
| **Add a new piece** (photos, name, price, colours…) | the back office → Products → **+ Add a new piece** (no code) |
| Any piece's photos or words (launch or added) | the back office → Products → **Edit** |
| Remove a piece from the shop | the back office → Products → **Delete** (restore it from "Deleted pieces") |
| Move an order on (confirm, pack, ship, out for delivery, delivered) | the back office → Orders → the buttons on its line |
| The DRUK 01 launch pieces' original words, prices and photos | `web/src/shared/druk01.ts` (photos in `web/public/media/druk/products/`) |
| The fonts | `web/src/app/layout.tsx` (which fonts) + `web/src/frontend/styles/globals.css` (where they apply) |
| Any piece's price, stock, or whether it is on sale | the back office → Products (it is stored in the database) |
| Shipping charge, free-shipping limit, stitching or gift-wrap price | `web/src/shared/pricing.ts` |
| WhatsApp number, Instagram, email | `web/src/shared/site.ts` |
| Who can open the back office | `STAFF_PHONES` / `STAFF_EMAILS` in `web/.env.local` |
| Words on the site (English; Tibetan to come) | `web/src/frontend/i18n.ts` |
| Colours, fonts, the room backgrounds | `web/src/frontend/styles/globals.css` |
| A home-page section | `web/src/frontend/components/home/` |
| How orders may move, who may cancel | `web/src/shared/orders.ts` + `web/src/backend/services/orders.ts` |
| Sign-in rules (session length, code limits) | `web/src/backend/auth/auth.ts` |
| SMS / email provider | `web/.env.local` (see `web/.env.example`) — code in `web/src/backend/messaging/` |
| The words of her order SMS / emails | `web/src/backend/services/notifications.ts` |
| A table or a column | `web/src/database/schema.ts`, then `npm --prefix web run db:generate` |
| An image or film | drop it in `web/media-raw/royal/`, then `npm --prefix web run media` |

## Commands (run from the project folder)

| Command | What it does |
|---|---|
| `npm --prefix web run dev` | runs the site at http://localhost:3000 |
| `npm --prefix web test` | runs the automated tests |
| `npm --prefix web run lint` | checks the code and the layer rules |
| `npm --prefix web run typecheck` | checks every type |
| `npm --prefix web run build` | builds the site for production |
| `npm --prefix web run media` | processes new images and films |
| `npm --prefix web run db:generate` | writes a migration after a change to `schema.ts` |
| `npm --prefix web run db:studio` | opens every table in the browser (stop the site first) |
