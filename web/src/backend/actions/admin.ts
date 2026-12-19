"use server";

import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, ne, or, sql, sum } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/database";
import { auditLog, order, orderItem, product, user } from "@/database/schema";
import { isPlaceholderEmail } from "@/shared/phone";
import { requireStaff } from "@/backend/auth/session";
import { setOrderStatus } from "@/backend/services/orders";
import { deleteProduct, productForEditing, restoreProduct, saveProduct } from "@/backend/services/products";
import { listSize } from "@/backend/services/account";
import { expireUnpaid } from "@/backend/services/payments";
import { WAITLIST_SOURCE } from "@/shared/waitlist";
import { sendMessagesSoon } from "@/backend/messaging/dispatch";
import { IN_PROGRESS, NEXT_STATUS, type OrderStatus } from "@/shared/orders";
import { run, UserError } from "@/backend/result";

/**
 * The back office. Every action checks for a staff session first and writes what it changed
 * to the audit log.
 */

const PAGE = 30;
const since = (days: number) => new Date(Date.now() - days * 86400_000);

export async function adminOverview() {
  return run(async () => {
    await requireStaff();
    const db = await getDb();
    sendMessagesSoon(); // and retry any customer message that could not be sent earlier
    await expireUnpaid(db).catch(() => {}); // and release online orders left unpaid
    const live = ne(order.status, "cancelled");
    const [today, week, month, waiting, low, customers, waitlist] = await Promise.all([
      db.select({ n: count(), total: sum(order.totalPaise) }).from(order).where(and(live, gte(order.createdAt, since(1)))),
      db.select({ n: count(), total: sum(order.totalPaise) }).from(order).where(and(live, gte(order.createdAt, since(7)))),
      db.select({ n: count(), total: sum(order.totalPaise) }).from(order).where(and(live, gte(order.createdAt, since(30)))),
      db.select({ status: order.status, n: count() }).from(order).where(inArray(order.status, IN_PROGRESS)).groupBy(order.status),
      db.select({ slug: product.slug, name: product.name, sizes: product.sizes, sizeStock: product.sizeStock }).from(product).where(and(eq(product.active, true), isNull(product.deletedAt))).orderBy(asc(product.sort)),
      db.select({ n: count() }).from(user).where(eq(user.role, "customer")),
      listSize(db, WAITLIST_SOURCE),
    ]);
    const money = (r: { n: number; total: string | null }[]) => ({ orders: r[0]?.n ?? 0, revenue: Number(r[0]?.total ?? 0) / 100 });
    // every size with two or fewer left, emptiest first
    const lowSizes = low
      .flatMap((p) => (p.sizes ?? Object.keys(p.sizeStock)).map((size) => ({ slug: p.slug, name: `${p.name} · ${size}`, stock: p.sizeStock[size] ?? 0 })))
      .filter((x) => x.stock <= 2)
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 40);
    return { today: money(today), week: money(week), month: money(month), waiting: Object.fromEntries(waiting.map((w) => [w.status, w.n])), low: lowSizes, customers: customers[0]?.n ?? 0, waitlist };
  });
}

const orderFilter = z.object({ status: z.string().optional(), q: z.string().trim().max(60).optional(), page: z.number().int().min(0).default(0) });

export async function adminOrders(input: unknown) {
  return run(async () => {
    await requireStaff();
    const f = orderFilter.parse(input ?? {});
    const db = await getDb();
    const where = and(
      f.status && f.status in NEXT_STATUS ? eq(order.status, f.status as OrderStatus) : undefined,
      f.q ? or(ilike(order.number, `%${f.q}%`), ilike(order.contactPhone, `%${f.q.replace(/\s/g, "")}%`), sql`${order.shipTo}->>'fullName' ilike ${`%${f.q}%`}`) : undefined,
    );
    const rows = await db
      .select({ number: order.number, status: order.status, totalPaise: order.totalPaise, createdAt: order.createdAt, shipTo: order.shipTo, phone: order.contactPhone, payment: order.paymentStatus, method: order.paymentMethod, userId: order.userId })
      .from(order)
      .where(where)
      .orderBy(desc(order.createdAt))
      .limit(PAGE + 1)
      .offset(f.page * PAGE);
    return { rows: rows.slice(0, PAGE).map(({ userId, ...r }) => ({ ...r, guest: !userId, createdAt: r.createdAt.toISOString(), city: r.shipTo.city, name: r.shipTo.fullName })), more: rows.length > PAGE };
  });
}

/** Move an order on — the rules (allowed steps, restocking, COD paid on delivery, the customer's SMS/email) live in backend/services. */
export async function adminSetStatus(input: unknown) {
  return run(async () => {
    const staff = await requireStaff();
    await setOrderStatus(await getDb(), staff.id, input);
    sendMessagesSoon(); // the customer hears about it straight away
    return true;
  });
}

export async function adminProducts() {
  return run(async () => {
    await requireStaff();
    const db = await getDb();
    const sold = db
      .select({ productId: orderItem.productId, n: sql<number>`sum(${orderItem.qty})::int`.as("n") })
      .from(orderItem)
      .innerJoin(order, eq(order.id, orderItem.orderId))
      .where(ne(order.status, "cancelled"))
      .groupBy(orderItem.productId)
      .as("sold");
    const rows = await db
      .select({
        slug: product.slug,
        name: product.name,
        category: product.category,
        pricePaise: product.pricePaise,
        stock: product.stock,
        sizes: product.sizes,
        sizeStock: product.sizeStock,
        active: product.active,
        added: product.added,
        edited: sql<boolean>`${product.blurb} is not null and not ${product.added}`,
        photos: product.photos,
        deletedAt: product.deletedAt,
        sold: sql<number>`coalesce(${sold.n}, 0)`,
      })
      .from(product)
      .leftJoin(sold, eq(sold.productId, product.id))
      .orderBy(desc(product.added), desc(product.sort));
    // added pieces first (newest first), then the launch pieces; the first uploaded photo for each; deleted ones apart
    const all = rows.map(({ photos, deletedAt, ...r }) => ({ ...r, thumb: photos?.[0]?.thumb ?? null, deletedAt: deletedAt?.toISOString() ?? null }));
    return { live: all.filter((r) => !r.deletedAt), deleted: all.filter((r) => r.deletedAt) };
  });
}

const productInput = z.object({
  slug: z.string().min(1).max(80),
  price: z.number().int().min(0).max(1_000_000).optional(),
  active: z.boolean().optional(),
});

export async function adminUpdateProduct(input: unknown) {
  return run(async () => {
    const staff = await requireStaff();
    const d = productInput.parse(input);
    const db = await getDb();
    const [before] = await db.select().from(product).where(eq(product.slug, d.slug)).limit(1);
    if (!before) throw new UserError("Product not found.");
    // stock is kept per size, so it is changed in the full editor (adminSaveProduct), never here
    const patch = { ...(d.price !== undefined && { pricePaise: d.price * 100 }), ...(d.active !== undefined && { active: d.active }) };
    if (!Object.keys(patch).length) return true;
    await db.update(product).set(patch).where(eq(product.id, before.id));
    await db.insert(auditLog).values({ actorId: staff.id, action: "product.update", entity: "product", entityId: d.slug, data: { before: { price: before.pricePaise / 100, active: before.active }, after: d } });
    return true;
  });
}

/** Add a new piece, or change any piece (words, photos, price, stock) — rules in backend/services/products.ts. */
export async function adminSaveProduct(input: unknown) {
  return run(async () => {
    const staff = await requireStaff();
    return saveProduct(await getDb(), staff.id, input);
  });
}

/** any piece's full record, for its edit form */
export async function adminProductForEditing(slug: string) {
  return run(async () => {
    await requireStaff();
    return productForEditing(await getDb(), String(slug));
  });
}

/** delete a piece from the shop (old orders keep it; it can be restored) */
export async function adminDeleteProduct(slug: string) {
  return run(async () => {
    const staff = await requireStaff();
    await deleteProduct(await getDb(), staff.id, String(slug));
    return true;
  });
}

export async function adminRestoreProduct(slug: string) {
  return run(async () => {
    const staff = await requireStaff();
    await restoreProduct(await getDb(), staff.id, String(slug));
    return true;
  });
}

export async function adminCustomers(input: unknown) {
  return run(async () => {
    await requireStaff();
    const f = z.object({ q: z.string().trim().max(60).optional(), page: z.number().int().min(0).default(0) }).parse(input ?? {});
    const db = await getDb();
    const spent = db
      .select({ userId: order.userId, orders: sql<number>`count(*)::int`.as("orders"), total: sql<number>`sum(${order.totalPaise})::int`.as("total"), last: sql<Date>`max(${order.createdAt})`.as("last") })
      .from(order)
      .where(ne(order.status, "cancelled"))
      .groupBy(order.userId)
      .as("spent");
    const rows = await db
      .select({ id: user.id, name: user.name, email: user.email, phone: user.phoneNumber, role: user.role, createdAt: user.createdAt, orders: sql<number>`coalesce(${spent.orders},0)`, total: sql<number>`coalesce(${spent.total},0)`, last: spent.last })
      .from(user)
      .leftJoin(spent, eq(spent.userId, user.id))
      .where(f.q ? or(ilike(user.name, `%${f.q}%`), ilike(user.email, `%${f.q}%`), ilike(user.phoneNumber, `%${f.q.replace(/\s/g, "")}%`)) : undefined)
      .orderBy(desc(user.createdAt))
      .limit(PAGE + 1)
      .offset(f.page * PAGE);
    return {
      rows: rows.slice(0, PAGE).map((r) => ({ ...r, email: isPlaceholderEmail(r.email) ? null : r.email, createdAt: r.createdAt.toISOString(), last: r.last ? new Date(r.last).toISOString() : null })),
      more: rows.length > PAGE,
    };
  });
}

export async function adminAudit() {
  return run(async () => {
    await requireStaff();
    const db = await getDb();
    const rows = await db
      .select({ action: auditLog.action, entity: auditLog.entity, entityId: auditLog.entityId, data: auditLog.data, at: auditLog.createdAt, by: user.name, byPhone: user.phoneNumber })
      .from(auditLog)
      .leftJoin(user, eq(user.id, auditLog.actorId))
      .orderBy(desc(auditLog.createdAt))
      .limit(80);
    return rows.map((r) => ({ ...r, at: r.at.toISOString() }));
  });
}
