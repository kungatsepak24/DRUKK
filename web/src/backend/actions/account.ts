"use server";

import { and, count, desc, eq, ne } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb } from "@/database";
import { account, address, order, orderItem, user } from "@/database/schema";
import { auth } from "@/backend/auth/auth";
import { isPlaceholderEmail } from "@/shared/phone";
import { requireViewer } from "@/backend/auth/session";
import { deleteAccount } from "@/backend/services/account";
import { listOrders } from "@/backend/services/orders";
import { findProduct } from "@/backend/services/products";
import { messagesFor } from "@/backend/services/notifications";
import { run, UserError } from "@/backend/result";
import { addressInput, emailPasswordInput } from "@/backend/validation";

const MAX_ADDRESSES = 10;

/** Everything the account page shows, in one trip. */
export async function getAccount() {
  return run(async () => {
    const v = await requireViewer();
    const db = await getDb();
    const [addresses, orders, cred] = await Promise.all([
      db.select().from(address).where(eq(address.userId, v.id)).orderBy(desc(address.isDefault), desc(address.updatedAt)),
      listOrders(db, v.id),
      db.select({ id: account.id }).from(account).where(and(eq(account.userId, v.id), eq(account.providerId, "credential"))).limit(1),
    ]);
    return {
      viewer: { name: v.name, email: isPlaceholderEmail(v.email) ? null : v.email, phone: v.phone, isStaff: v.isStaff },
      hasPassword: cred.length > 0,
      addresses,
      orders,
    };
  });
}

/** A phone-only customer adds an email and password, so they can also sign in that way. */
export async function addEmailAndPassword(input: unknown) {
  return run(async () => {
    const v = await requireViewer();
    const { email, password } = emailPasswordInput.parse(input);
    const db = await getDb();
    if (!isPlaceholderEmail(v.email)) throw new UserError("Your account already has an email.");
    const [taken] = await db.select({ id: user.id }).from(user).where(and(eq(user.email, email), ne(user.id, v.id))).limit(1);
    if (taken) throw new UserError("That email already belongs to another account. Sign in with it instead.", "email");
    await db.update(user).set({ email, emailVerified: false }).where(eq(user.id, v.id));
    await auth.api.setPassword({ body: { newPassword: password }, headers: await headers() });
    await auth.api.sendVerificationEmail({ body: { email, callbackURL: "/account" } }).catch(() => {});
    return { email };
  });
}

/* ───────────── addresses ───────────── */

export async function saveAddress(id: string | null, input: unknown) {
  return run(async () => {
    const v = await requireViewer();
    const data = addressInput.parse(input);
    const db = await getDb();
    return db.transaction(async (tx) => {
      const [{ n }] = await tx.select({ n: count() }).from(address).where(eq(address.userId, v.id));
      if (!id && n >= MAX_ADDRESSES) throw new UserError(`You can keep up to ${MAX_ADDRESSES} addresses.`);
      const isDefault = data.isDefault || n === 0;
      if (isDefault) await tx.update(address).set({ isDefault: false }).where(eq(address.userId, v.id));
      if (id) {
        const [row] = await tx
          .update(address)
          .set({ ...data, isDefault })
          .where(and(eq(address.id, id), eq(address.userId, v.id)))
          .returning();
        if (!row) throw new UserError("That address no longer exists.");
        return row;
      }
      const [row] = await tx
        .insert(address)
        .values({ ...data, isDefault, userId: v.id })
        .returning();
      return row;
    });
  });
}

export async function deleteAddress(id: string) {
  return run(async () => {
    const v = await requireViewer();
    const db = await getDb();
    await db.transaction(async (tx) => {
      const [gone] = await tx
        .delete(address)
        .where(and(eq(address.id, id), eq(address.userId, v.id)))
        .returning();
      if (gone?.isDefault) {
        const [next] = await tx.select({ id: address.id }).from(address).where(eq(address.userId, v.id)).orderBy(desc(address.updatedAt)).limit(1);
        if (next) await tx.update(address).set({ isDefault: true }).where(eq(address.id, next.id));
      }
    });
    return true;
  });
}

/* ───────────── orders ───────────── */

/** One order with its pieces and history — for its owner, or for staff. */
export async function getOrder(number: string) {
  return run(async () => {
    const v = await requireViewer();
    const db = await getDb();
    const [o] = await db.select().from(order).where(eq(order.number, number)).limit(1);
    if (!o || (o.userId !== v.id && !v.isStaff)) throw new UserError("We could not find that order.");
    const rows = await db.select().from(orderItem).where(eq(orderItem.orderId, o.id));
    // each line with its piece (for the photo) — a launch piece or one added in the back office
    const items = await Promise.all(rows.map(async (i) => ({ ...i, piece: await findProduct(db, i.slug, { includeDeleted: true }) })));
    const events = await db.query.orderEvent.findMany({ where: (e, { eq: is }) => is(e.orderId, o.id), orderBy: (e, { asc }) => asc(e.createdAt) });
    return {
      ...o,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      items,
      events: events.map((e) => ({ status: e.status, note: e.note, at: e.createdAt.toISOString() })),
      // the SMS / emails they were sent about it — shown to staff only
      messages: v.isStaff ? await messagesFor(db, o.id) : [],
    };
  });
}

/** quietly used by the checkout to show saved addresses */
export async function getCheckoutBook() {
  return run(async () => {
    const v = await requireViewer();
    const db = await getDb();
    const addresses = await db.select().from(address).where(eq(address.userId, v.id)).orderBy(desc(address.isDefault), desc(address.updatedAt));
    return {
      viewer: { name: v.name, phone: v.phone, email: isPlaceholderEmail(v.email) ? null : v.email },
      addresses,
    };
  });
}

/* ───────────── leaving ───────────── */

/** "Delete my account" — the rules live in backend/services/account.ts. */
export async function deleteMyAccount() {
  return run(async () => {
    const v = await requireViewer();
    await deleteAccount(await getDb(), v.id);
    return true;
  });
}
