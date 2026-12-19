import "server-only";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { DB } from "@/database";
import { address, auditLog, cartItem, order, orderEvent, orderItem, product, type AddressSnapshot, type LineOptions } from "@/database/schema";
import { lineKey } from "@/shared/bag";
import { productBySlug } from "@/shared/catalog";
import { isPlaceholderEmail } from "@/shared/phone";
import { lineExtras, paise, shippingFor } from "@/shared/pricing";
import { CUSTOMER_CAN_CANCEL, NEXT_STATUS, type OrderStatus } from "@/shared/orders";
import { UserError } from "@/backend/result";
import { checkoutInput, statusInput, trackInput } from "@/backend/validation";
import { queueOrderMessages } from "@/backend/services/notifications";
import { toProduct } from "@/backend/services/products";

/**
 * The rules of an order — placing it, moving it along, cancelling it.
 * Plain functions that take the database: the website's actions call them after checking
 * who is asking, and the tests call them directly (tests/orders.test.ts).
 */

export type Buyer = { id: string; name: string; email: string; phone: string | null };
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

/**
 * Place an order — by a signed-in customer (a saved address) or a guest (an address typed in),
 * paid by cash on delivery or online — all in one database transaction:
 *   1. the same checkout sent twice returns the first order (idempotency key — guests too);
 *   2. prices come from the database, never from the browser;
 *   3. each piece's stock is taken from its size with a guarded update — if two customers reach
 *      the last Medium at once, only one gets it, and the other is told kindly;
 *   4. the order keeps a snapshot of the address and prices;
 *   5. a signed-in customer's saved bag is emptied;
 *   6. the "thank you" SMS and email are queued with it (services/notifications.ts) — for an online
 *      payment, only once the payment is verified (services/payments.ts), so nobody is thanked
 *      for an order they did not pay for.
 * `online` says whether online payments are set up; without it only cash on delivery is taken.
 */
export async function placeOrder(db: DB, buyer: Buyer | null, input: unknown, opts: { online?: boolean } = {}) {
  const data = checkoutInput.parse(input);
  if (data.paymentMethod === "online" && !opts.online) throw new UserError("Online payment is not available yet — please choose cash on delivery.");
  const sameCheckout = () => and(buyer ? eq(order.userId, buyer.id) : isNull(order.userId), eq(order.idempotencyKey, data.idempotencyKey));
  const earlier = async () => {
    const [o] = await db.select({ number: order.number, total: order.totalPaise, paymentMethod: order.paymentMethod }).from(order).where(sameCheckout()).limit(1);
    return o ? { number: o.number, total: o.total, paymentMethod: o.paymentMethod, fresh: false } : null;
  };

  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx.select({ number: order.number, total: order.totalPaise, paymentMethod: order.paymentMethod }).from(order).where(sameCheckout()).limit(1);
      if (existing) return { number: existing.number, total: existing.total, paymentMethod: existing.paymentMethod, fresh: false };
      return await place(tx, buyer, data);
    });
  } catch (e) {
    // two identical guest checkouts at the very same moment: the database let only one through
    const again = !(e instanceof UserError) && (await earlier());
    if (again) return again;
    throw e;
  }
}

async function place(tx: Tx, buyer: Buyer | null, data: ReturnType<typeof checkoutInput.parse>) {
  {
    let ship: AddressSnapshot;
    if (buyer) {
      if (!data.addressId) throw new UserError("Please choose a delivery address.", "addressId");
      const [row] = await tx.select().from(address).where(and(eq(address.id, data.addressId), eq(address.userId, buyer.id))).limit(1);
      if (!row) throw new UserError("Please choose a delivery address.", "addressId");
      ship = row;
    } else {
      if (!data.guest) throw new UserError("Please tell us where to deliver.", "address");
      ship = data.guest.address;
    }

    // merge repeated lines (the same piece in the same size), check every choice against the catalogue
    const lines = new Map<string, (typeof data.lines)[number]>();
    for (const l of data.lines) {
      const k = lineKey(l);
      const prev = lines.get(k);
      lines.set(k, prev ? { ...l, qty: Math.min(10, prev.qty + l.qty) } : l);
    }

    const rows = await tx.select().from(product).where(inArray(product.slug, [...new Set([...lines.values()].map((l) => l.slug))]));
    const bySlug = new Map(rows.map((r) => [r.slug, r]));
    const items: Omit<typeof orderItem.$inferInsert, "orderId">[] = [];
    let subtotal = 0;
    let extras = 0;

    for (const l of lines.values()) {
      const row = bySlug.get(l.slug);
      // the piece as the shop shows it: catalogue words with staff's changes, sizes and stock from the row
      const info = row ? toProduct(row) : undefined;
      if (!row || !info || !row.active || row.deletedAt || (!row.added && !productBySlug(row.slug))) throw new UserError(`${info?.name ?? "A piece in your bag"} is no longer available. Please remove it from your bag.`);
      const size = l.size;
      if (!size || !info.sizes.includes(size)) throw new UserError(`Please choose a size for ${info.name}.`);
      const options: LineOptions = { size, giftWrap: l.giftWrap };

      // take the stock from this size — only if there is enough of it (the row is locked by the update)
      const left = sql`coalesce((${product.sizeStock} ->> ${size})::int, 0)`;
      const taken = await tx
        .update(product)
        .set({ sizeStock: sql`jsonb_set(${product.sizeStock}, array[${size}]::text[], to_jsonb(${left} - ${l.qty}::int))`, stock: sql`${product.stock} - ${l.qty}::int` })
        .where(and(eq(product.id, row.id), sql`${left} >= ${l.qty}::int`))
        .returning({ id: product.id });
      if (!taken.length) {
        const have = info.sizeStock[size] ?? 0;
        throw new UserError(have > 0 ? `Only ${have} of ${info.name} in size ${size} left — please lower the quantity.` : `${info.name} in size ${size} has just sold out. Please choose another size or remove it from your bag.`);
      }

      const lineExtra = paise(lineExtras(options));
      subtotal += row.pricePaise * l.qty;
      extras += lineExtra * l.qty;
      items.push({ productId: row.id, slug: row.slug, name: row.name, unitPricePaise: row.pricePaise, extrasPaise: lineExtra, qty: l.qty, options });
    }

    const shipping = paise(shippingFor((subtotal + extras) / 100));
    // both drivers (embedded and server Postgres) answer with { rows }
    const seq = (await tx.execute(sql`select nextval('order_number_seq')::int as n`)) as unknown as { rows: { n: number }[] };
    const [o] = await tx
      .insert(order)
      .values({
        number: `DR-${seq.rows[0].n}`,
        userId: buyer?.id ?? null,
        paymentMethod: data.paymentMethod,
        subtotalPaise: subtotal,
        extrasPaise: extras,
        shippingPaise: shipping,
        totalPaise: subtotal + extras + shipping,
        contactPhone: buyer?.phone ?? ship.phone,
        contactEmail: buyer ? (isPlaceholderEmail(buyer.email) ? null : buyer.email) : (data.guest?.email ?? null),
        shipTo: { fullName: ship.fullName, phone: ship.phone, line1: ship.line1, line2: ship.line2 ?? null, landmark: ship.landmark ?? null, city: ship.city, state: ship.state, pincode: ship.pincode },
        note: data.note ?? null,
        idempotencyKey: data.idempotencyKey,
      })
      .returning();
    await tx.insert(orderItem).values(items.map((i) => ({ ...i, orderId: o.id })));
    const online = data.paymentMethod === "online";
    await tx.insert(orderEvent).values({ orderId: o.id, status: "placed", note: online ? "Order placed · waiting for online payment" : buyer ? "Order placed · cash on delivery" : "Order placed as a guest · cash on delivery", actorId: buyer?.id ?? null });
    if (buyer) await tx.delete(cartItem).where(eq(cartItem.userId, buyer.id));
    if (!online) await queueOrderMessages(tx, o, "placed");
    return { number: o.number, total: o.totalPaise, paymentMethod: o.paymentMethod, fresh: true };
  }
}

/** Put every piece of an order back on the shelf, in its size (a cancellation, a return, an unpaid online order). */
export async function restock(tx: Tx, orderId: string) {
  const items = await tx.select().from(orderItem).where(eq(orderItem.orderId, orderId));
  for (const i of items) {
    if (!i.productId) continue;
    const size = i.options.size;
    const back = size
      ? { sizeStock: sql`jsonb_set(${product.sizeStock}, array[${size}]::text[], to_jsonb(coalesce((${product.sizeStock} ->> ${size})::int, 0) + ${i.qty}::int))`, stock: sql`${product.stock} + ${i.qty}::int` }
      : { stock: sql`${product.stock} + ${i.qty}::int` };
    await tx.update(product).set(back).where(eq(product.id, i.productId));
  }
}

/**
 * Staff move an order on. Only the real path of a parcel is allowed (shared/orders.ts).
 * Cancelling or a return puts the pieces back in stock; delivery marks cash on delivery as paid.
 * The customer's SMS and email for the new step are queued in the same transaction (the staff
 * note stays in our own history — it is never sent to them).
 */
export async function setOrderStatus(db: DB, staffId: string, input: unknown) {
  const d = statusInput.parse(input);
  await db.transaction(async (tx) => {
    const [o] = await tx.select().from(order).where(eq(order.number, d.number)).limit(1).for("update");
    if (!o) throw new UserError("Order not found.");
    if (!NEXT_STATUS[o.status].includes(d.status)) throw new UserError(`An order that is ${o.status} cannot become ${d.status}.`);
    if (o.paymentMethod === "online" && o.paymentStatus !== "paid" && d.status !== "cancelled") throw new UserError("This order is still waiting for its online payment — it can only be cancelled until it is paid.");
    if (d.status === "cancelled" || d.status === "returned") await restock(tx, o.id);
    const [now] = await tx
      .update(order)
      .set({
        status: d.status,
        paymentStatus: d.status === "delivered" && o.paymentMethod === "cod" ? "paid" : d.status === "returned" && o.paymentStatus === "paid" ? "refunded" : o.paymentStatus,
        trackingUrl: d.trackingUrl ? d.trackingUrl : o.trackingUrl,
      })
      .where(eq(order.id, o.id))
      .returning();
    await queueOrderMessages(tx, now, d.status);
    await tx.insert(orderEvent).values({ orderId: o.id, status: d.status, note: d.note || null, actorId: staffId });
    await tx.insert(auditLog).values({ actorId: staffId, action: "order.status", entity: "order", entityId: o.number, data: { from: o.status, to: d.status, note: d.note } });
  });
}

/** A customer cancels their own order — only until we have confirmed it with them. */
export async function cancelOwnOrder(db: DB, customerId: string, number: string) {
  await db.transaction(async (tx) => {
    const [o] = await tx.select().from(order).where(eq(order.number, number)).limit(1).for("update");
    if (!o || o.userId !== customerId) throw new UserError("We could not find that order.");
    if (!CUSTOMER_CAN_CANCEL.includes(o.status as OrderStatus))
      throw new UserError("This order is already being prepared, so it can no longer be cancelled here. Please contact us and we will help.");
    await restock(tx, o.id);
    const [now] = await tx.update(order).set({ status: "cancelled" }).where(eq(order.id, o.id)).returning();
    await tx.insert(orderEvent).values({ orderId: o.id, status: "cancelled", note: "Cancelled by the customer", actorId: customerId });
    await queueOrderMessages(tx, now, "cancelled", "This was done at your request");
  });
}

/**
 * A customer's orders for their account page, newest first: what they paid, where it is, how
 * many pieces, and its finest piece (for its picture and name).
 */
export async function listOrders(db: DB, userId: string, limit = 50) {
  const rows = await db
    .select({ id: order.id, number: order.number, status: order.status, totalPaise: order.totalPaise, createdAt: order.createdAt })
    .from(order)
    .where(eq(order.userId, userId))
    .orderBy(desc(order.createdAt))
    .limit(limit);
  if (!rows.length) return [];
  const items = await db
    .select({ orderId: orderItem.orderId, slug: orderItem.slug, qty: orderItem.qty })
    .from(orderItem)
    .where(inArray(orderItem.orderId, rows.map((r) => r.id)))
    // the finest piece leads: its picture and name stand for the order
    .orderBy(desc(orderItem.unitPricePaise), asc(orderItem.slug));
  return rows.map((r) => {
    const mine = items.filter((i) => i.orderId === r.id);
    return {
      number: r.number,
      status: r.status as OrderStatus,
      totalPaise: r.totalPaise,
      createdAt: r.createdAt.toISOString(),
      pieces: mine.reduce((n, i) => n + i.qty, 0),
      firstSlug: mine[0]?.slug ?? "",
    };
  });
}

/**
 * A guest (or anyone) following an order without signing in: the order number and the phone it
 * was placed with must both match, so numbers cannot be guessed. Only what the customer needs is
 * returned — no address beyond the city, no email.
 */
export async function orderForTracking(db: DB, input: unknown) {
  const { number, phone } = trackInput.parse(input);
  const [o] = await db.select().from(order).where(eq(order.number, number)).limit(1);
  if (!o || (o.contactPhone !== phone && o.shipTo.phone !== phone)) throw new UserError("We could not find an order with that number and phone. Please check both.");
  const [items, events] = await Promise.all([
    db.select({ name: orderItem.name, qty: orderItem.qty, options: orderItem.options, slug: orderItem.slug }).from(orderItem).where(eq(orderItem.orderId, o.id)),
    db.select({ status: orderEvent.status, at: orderEvent.createdAt }).from(orderEvent).where(eq(orderEvent.orderId, o.id)).orderBy(asc(orderEvent.createdAt)),
  ]);
  return {
    number: o.number,
    status: o.status as OrderStatus,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    totalPaise: o.totalPaise,
    city: o.shipTo.city,
    trackingUrl: o.trackingUrl,
    placedAt: o.createdAt.toISOString(),
    items: items.map((i) => ({ name: i.name, qty: i.qty, size: i.options.size ?? null, slug: i.slug })),
    steps: events.filter((e) => e.status).map((e) => ({ status: e.status as OrderStatus, at: e.at.toISOString() })),
  };
}
