/**
 * The DRUK database (PostgreSQL, via Drizzle ORM).
 *
 * Conventions
 *  - Money is stored as whole paise in integers (₹1 = 100 paise) — never floats.
 *  - Every table has created_at / updated_at with time zone.
 *  - An order keeps a snapshot of what was bought, at what price, sent where — so later
 *    edits to a product or an address never change history.
 *  - Check constraints guard the numbers (no negative stock, no zero-quantity lines).
 *
 * The first four tables belong to the sign-in system (Better Auth) and keep its field names.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
// relative, so drizzle-kit (which reads this file on its own) can find it
import { ORDER_STATUSES } from "../shared/orders";
import type { Photo } from "../shared/catalog";

const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull();

/* ───────────────────────── sign-in (Better Auth) ───────────────────────── */

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    // phone sign-in
    phoneNumber: text("phone_number").unique(),
    phoneNumberVerified: boolean("phone_number_verified").default(false),
    // staff roles and bans
    role: text("role").default("customer"),
    banned: boolean("banned").default(false),
    banReason: text("ban_reason"),
    banExpires: timestamp("ban_expires", { withTimezone: true }),
  },
  (t) => [index("user_role_idx").on(t.role)],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    impersonatedBy: text("impersonated_by"),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/* ───────────────────────── the customer ───────────────────────── */

/** Delivery addresses. Orders copy the address they used, so these can be edited or removed freely. */
export const address = pgTable(
  "address",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    label: text("label").default("Home").notNull(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    line1: text("line1").notNull(),
    line2: text("line2"),
    landmark: text("landmark"),
    city: text("city").notNull(),
    state: text("state").notNull(),
    pincode: text("pincode").notNull(),
    isDefault: boolean("is_default").default(false).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("address_user_idx").on(t.userId),
    // at most one default address per customer
    uniqueIndex("address_one_default_idx").on(t.userId).where(sql`${t.isDefault}`),
    check("address_pincode_chk", sql`${t.pincode} ~ '^[1-9][0-9]{5}$'`),
  ],
);

/* ───────────────────────── the catalogue ───────────────────────── */

export const categoryEnum = pgEnum("category", ["winter", "summer"]);

/**
 * The commercial truth about each piece: its price, how many are left, whether it is on sale.
 * Words and photographs of the launch pieces live with the storefront (src/shared/druk01.ts); the slug joins the two.
 */
export const product = pgTable(
  "product",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    category: categoryEnum("category").notNull(),
    pricePaise: integer("price_paise").notNull(),
    /** units left of each size ({ "M": 8, "L": 3 }); every change to it also sets `stock` in the same statement */
    sizeStock: jsonb("size_stock").$type<Record<string, number>>().default({}).notNull(),
    /** units left in all sizes together — always the sum of size_stock */
    stock: integer("stock").default(0).notNull(),
    active: boolean("active").default(true).notNull(),
    sort: integer("sort").default(0).notNull(),
    /*
     * A piece added in the back office carries its own words and photos here. The DRUK 01
     * launch pieces keep theirs in src/shared/druk01.ts, so these stay empty for them —
     * until staff edit one, when its new words (and any new photos) are kept here instead.
     */
    added: boolean("added").default(false).notNull(),
    /** what kind of piece (tee, hoodie, jacket … — shared/catalog.ts TYPES) */
    type: text("type").default("tee").notNull(),
    colour: text("colour"),
    colourFamily: text("colour_family"),
    blurb: text("blurb"),
    details: jsonb("details").$type<string[]>(),
    sizes: jsonb("sizes").$type<string[]>(),
    photos: jsonb("photos").$type<Photo[]>(),
    /** deleted in the back office: gone from the shop and the product list, kept for old orders (and can be restored) */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("product_category_idx").on(t.category, t.active),
    index("product_added_idx").on(t.added, t.createdAt),
    check("product_price_chk", sql`${t.pricePaise} >= 0`),
    check("product_stock_chk", sql`${t.stock} >= 0`),
  ],
);

/* ───────────────────────── bag and wishlist ───────────────────────── */

/** The bag, kept on the server for signed-in customers so it follows them to every device. */
export const cartItem = pgTable(
  "cart_item",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id, { onDelete: "cascade" }),
    qty: integer("qty").default(1).notNull(),
    /** what makes two lines different: size, gift wrap */
    options: jsonb("options").$type<LineOptions>().default({}).notNull(),
    optionsKey: text("options_key").default("").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("cart_item_line_idx").on(t.userId, t.productId, t.optionsKey), check("cart_item_qty_chk", sql`${t.qty} between 1 and 10`)],
);

export const wishlistItem = pgTable(
  "wishlist_item",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

/* ───────────────────────── orders ───────────────────────── */

export const orderStatusEnum = pgEnum("order_status", ORDER_STATUSES);
export const paymentMethodEnum = pgEnum("payment_method", ["cod", "online"]);
export const paymentStatusEnum = pgEnum("payment_status", ["pending", "paid", "refunded", "failed"]);

/** DR-10001, DR-10002 … — short, speakable order numbers for the phone and WhatsApp */
export const orderNumberSeq = pgSequence("order_number_seq", { startWith: 10001 });

export type LineOptions = { size?: string; giftWrap?: boolean };
export type AddressSnapshot = { fullName: string; phone: string; line1: string; line2?: string | null; landmark?: string | null; city: string; state: string; pincode: string };

export const order = pgTable(
  "order",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    number: text("number").notNull().unique(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    status: orderStatusEnum("status").default("placed").notNull(),
    paymentMethod: paymentMethodEnum("payment_method").default("cod").notNull(),
    paymentStatus: paymentStatusEnum("payment_status").default("pending").notNull(),
    subtotalPaise: integer("subtotal_paise").notNull(),
    extrasPaise: integer("extras_paise").default(0).notNull(),
    shippingPaise: integer("shipping_paise").default(0).notNull(),
    totalPaise: integer("total_paise").notNull(),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone").notNull(),
    shipTo: jsonb("ship_to").$type<AddressSnapshot>().notNull(),
    note: text("note"),
    /** the same checkout sent twice (a double tap, a flaky connection) makes one order, not two */
    idempotencyKey: text("idempotency_key").notNull(),
    trackingUrl: text("tracking_url"),
    /** online payments: Razorpay's order and payment ids (the payment id is set once the payment is verified) */
    razorpayOrderId: text("razorpay_order_id"),
    razorpayPaymentId: text("razorpay_payment_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("order_user_idx").on(t.userId, t.createdAt),
    index("order_status_idx").on(t.status, t.createdAt),
    uniqueIndex("order_idempotency_idx").on(t.userId, t.idempotencyKey),
    // a guest has no user id, and Postgres treats empty ids as all different — so guests get their own guard
    uniqueIndex("order_guest_idempotency_idx").on(t.idempotencyKey).where(sql`${t.userId} is null`),
    uniqueIndex("order_razorpay_idx").on(t.razorpayOrderId),
    check("order_total_chk", sql`${t.totalPaise} = ${t.subtotalPaise} + ${t.extrasPaise} + ${t.shippingPaise}`),
  ],
);

export const orderItem = pgTable(
  "order_item",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => product.id, { onDelete: "set null" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    unitPricePaise: integer("unit_price_paise").notNull(),
    extrasPaise: integer("extras_paise").default(0).notNull(),
    qty: integer("qty").notNull(),
    options: jsonb("options").$type<LineOptions>().default({}).notNull(),
  },
  (t) => [index("order_item_order_idx").on(t.orderId), check("order_item_qty_chk", sql`${t.qty} >= 1`)],
);

/** Every change to an order, by whom and when — the order's own history. */
export const orderEvent = pgTable(
  "order_event",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "cascade" }),
    status: orderStatusEnum("status"),
    note: text("note"),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("order_event_order_idx").on(t.orderId, t.createdAt)],
);

/* ───────────────────────── messages to customers ───────────────────────── */

export const messageChannelEnum = pgEnum("message_channel", ["sms", "email"]);
export const messageStateEnum = pgEnum("message_state", ["pending", "sending", "sent", "failed"]);

/**
 * Every SMS and email the shop sends a customer about their order ("placed", "on its way",
 * "out for delivery", "delivered" …). Each is written in the same transaction as the change
 * it reports — so a message is never lost and never sent for a change that did not happen —
 * and sent straight after (backend/services/notifications.ts). One that fails is tried again,
 * up to five times; staff see each one's fate on the order in the back office.
 */
export const orderMessage = pgTable(
  "order_message",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "cascade" }),
    /** the order status it reports */
    event: orderStatusEnum("event").notNull(),
    channel: messageChannelEnum("channel").notNull(),
    to: text("to").notNull(),
    subject: text("subject"),
    body: text("body").notNull(),
    /** for providers that send pre-approved templates (MSG91 in India): the values to fill in */
    vars: jsonb("vars").$type<Record<string, string>>().default({}).notNull(),
    state: messageStateEnum("state").default("pending").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    lastError: text("last_error"),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    // one message per order, event and channel: a retried change never texts them twice
    uniqueIndex("order_message_once_idx").on(t.orderId, t.event, t.channel),
    index("order_message_due_idx").on(t.state, t.createdAt),
  ],
);

/** What staff changed in the back office (prices, stock, roles) — kept for accountability. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    data: jsonb("data"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_entity_idx").on(t.entity, t.entityId), index("audit_log_created_idx").on(t.createdAt)],
);

/* ───────────────────────── letters from the palace ───────────────────────── */

/** The newsletter list (the form in the footer). Unsubscribing keeps the row, marked, so it is never re-added by mistake. */
export const newsletterSubscriber = pgTable("newsletter_subscriber", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  source: text("source").default("footer").notNull(),
  createdAt: createdAt(),
  unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
});
