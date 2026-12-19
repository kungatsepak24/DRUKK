# DRUK

*Rooted in Culture. Made for Now.* Contemporary Tibetan streetwear — the DRUK online shop.


## Run it

```powershell
npm --prefix web install
npm --prefix web run dev
```

Open http://localhost:3000. The intro film plays once per visit: close the tab and open the site again to see it again.

## DRUK: the opening and the early-access list

- **The opening:** the thunder-dragon intro film plays once per visit, then its last frame (the gold DRUK) glides into the home page's first screen. The films and stills are in `public/media/druk/`.
- **The early-access list:** back office → Overview shows how many people joined the DRUK 01 list, and **Download the list (CSV)** exports it. Sign-ups are stored in the newsletter table with the source `waitlist-drop-01` (`src/shared/waitlist.ts`).

## DRUK: checkout, payments and tracking

- **Guest checkout:** shoppers can buy without an account (name, mobile, optional email, address). A double tap never makes two orders.
- **Online payments (Razorpay):** set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` in `web/.env.local` (test keys first). Until then the checkout offers cash on delivery only.
  - The order is created and its stock held, and Razorpay's window opens.
  - The payment is accepted only after its signature checks out on the server, and only then are the "thank you" SMS and email sent.
  - An order left unpaid for 30 minutes is released and its stock goes back.
  - Staff cannot confirm an order until it is paid.
  - Webhook URL: `https://your-domain/api/payments/razorpay`, with the events `payment.captured` and `order.paid`.
- **Tracking:** `/track` finds an order by its number plus the mobile it was placed with. Guests' messages link there; account holders keep their account page.
- **Search:** `/search`, plus the magnifier in the header.
- **SEO:** `/sitemap.xml`, `/robots.txt`, and product data for search engines. Set `SITE_URL` to the real address when the site goes online.
- **Size guides:** add real measurements in `web/src/shared/sizeguide.ts`. A product page shows "Size guide" only for kinds of piece that have them.
- **Tibetan:** give `plan/translation-bo.json` to a translator and save the result as `web/src/frontend/translations/bo.json`. The English/Tibetan switch then appears by itself.
- **Placeholder media:** `npm --prefix web run media:druk` rebuilds the homepage films and images from the intro film and the product photos. Replace them with real campaign media when it exists.

## Swapping in the generated images and videos

1. Save each file into `web/media-raw/royal/`. The name only has to start with its ID (`H1-…`, `S3-…`, `P7-…`), as listed in the prompts doc.
2. Run:

```powershell
npm --prefix web run media
```

Every labelled placeholder whose file has arrived now shows the real image or video. To redo only some files, name them: `npm --prefix web run media -- H1 S3`.

What the script does for you:

- **Watermarks:** it finds the Gemini / Veo sparkle (and the word "Veo") in the bottom-right corner and removes it. Stills are trimmed just past the mark, so nothing is painted in; films have only the star's own pixels filled. A file without the mark is never touched. Run `npm --prefix web run media -- --scan` to see which files carry one.
- **Logos:** the black background becomes transparent and the artwork is trimmed. L1 also gives the wordmark on its own (`L1-logo-master-wordmark.png`), which the header, opening and curtain use.
- **Cut-outs:** the magenta background is keyed out, the pink fringe removed, and the bird or moth trimmed.
- **Products (P1–P16):** each piece is found on its studio backdrop and framed in a 4:5 portrait at the same scale as the others, standing on its floor; where the frame runs past the photo, the plain wall is continued above it. Nothing is cropped off a wide saree.
- **Loops:** films that loop on the site (O4, K0–K3, V1, V2) get a cross-faded loop point, so they never jump.
- **Re-runs:** only new or changed files are processed (add `-- --force` to redo everything). Each file's address carries a version, so browsers never show an old copy.

## What is where

The full map — every folder, what it does, and "I want to change…" — is in [ARCHITECTURE.md](ARCHITECTURE.md). In short:

| Layer | Folder | Job |
|---|---|---|
| Addresses | `web/src/app` | one folder per URL; puts pages together |
| Frontend | `web/src/frontend` | what people see: screens, buttons, animations |
| Backend | `web/src/backend` | the rules and the guards (server only) |
| Database | `web/src/database` | PostgreSQL tables and their migrations |
| Shared | `web/src/shared` | plain facts used by all: catalogue, prices, statuses |
| Tests | `web/tests` | automated tests (`npm --prefix web test`) |


## Accounts, orders and the back office (phase 2)

Everything below works on your computer with no accounts or payments to set up. Settings live in `web/.env.local`, which is created with a fresh secret key; `web/.env.example` lists every option.

**Customers**
- Sign in with a mobile number and a one-time code. The first code creates the account, so there is no separate sign-up.
- Or create an account with email and password; Chrome and Safari offer to save and fill it.
- Customers stay signed in for 60 days, renewed on every visit.
- The account page (`/account`) keeps orders and delivery addresses, and shows each device they're signed in on.
- The bag and wishlist follow a signed-in customer to every device.
- Checkout (`/checkout`) is cash on delivery: address, an optional note, then the order page with its progress.
- A customer can cancel her own order until staff confirm it, and can delete her account from Profile & security. Past orders stay in the books, unlinked from her.
- The footer's newsletter form saves to the database, with a hidden trap field against bots.

**Staff (the back office, `/admin`)**
- Put your three mobile numbers (or emails) in `web/.env.local`, for example `STAFF_PHONES=+919876543210,+919812345678`, then restart the site.
- Those people sign in like customers, and the back office opens for them.
- It covers today's orders and takings, new orders to call and confirm, and orders moved through confirmed → packed → shipped (with a tracking link) → delivered.
- Cancelling an order or marking it returned puts the stock back.
- Staff can also edit prices, stock and whether a piece is on sale, see customers, and read a log of every staff change.

**While testing locally:** no SMS or email is sent. The sign-in page shows the code, and every message appears at http://localhost:3000/dev/outbox. This exists only in development.

**Before going live** (in `web/.env.local` on the server):
1. `BETTER_AUTH_URL=https://your-domain.in`, and a new `BETTER_AUTH_SECRET`.
2. SMS: `SMS_PROVIDER=msg91` with an auth key and a DLT-approved OTP template (Indian telecom rules require this), or Twilio. Without it, phone sign-in refuses to pretend a code was sent.
3. Email: `EMAIL_PROVIDER=resend` with an API key and your domain (free up to 3,000 emails a month).
4. Database: set `DATABASE_URL` to a hosted PostgreSQL (Neon and Supabase have free tiers). The same tables are created automatically on first start.

**The database** is PostgreSQL. Locally it runs embedded inside the site (files in `web/.data/pglite`), or on a full server with `docker compose -f web/docker-compose.yml up -d` plus `DATABASE_URL`.
- Money is stored in paise and orders keep a snapshot of prices and addresses.
- Stock can never go below zero: two people buying the last piece at once cannot both get it.
- Every order change is recorded.
- To back up the local database, stop the site and copy `web/.data`.
- After changing `web/src/database/schema.ts`, run `npm --prefix web run db:generate`.

**Tests:** `npm --prefix web test` runs 25 automated checks:
- the order rules: prices, stock, the last piece going to only one of two buyers, double taps, the order's path, cancellations, account deletion;
- the shared rules: phone formats, PIN codes, shipping.

They run against a real PostgreSQL held in memory and never touch the shop's database. `/api/health` answers whether the site and database are up.

**Security:** passwords are hashed (scrypt), cookies are httpOnly, Secure and SameSite, and sign-in is rate-limited (3 codes a minute). Requests from other sites are refused. Every server action checks who is asking and validates its input. Staff access comes only from the settings file, and pages send strict security headers.

## Next phases

3. Online payments (Razorpay: UPI, cards, net banking), WhatsApp order updates.
4. Product words and photos editable from the back office; coupons.
5. Hosting, domain, performance and a final security review, then launch.
