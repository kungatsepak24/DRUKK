import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import type { DB } from "@/database";
import { order, orderEvent } from "@/database/schema";
import { UserError } from "@/backend/result";
import { queueOrderMessages } from "@/backend/services/notifications";
import { restock } from "@/backend/services/orders";

/**
 * Online payments through Razorpay (UPI, cards, net banking).
 *
 *   1. placeOrder (services/orders.ts) writes the order, takes the stock and marks it
 *      "waiting for payment" — no messages yet;
 *   2. createRazorpayOrder asks Razorpay for a payment order of exactly the order's total;
 *   3. the customer pays in Razorpay's own window; the browser sends back the payment id and a
 *      signature, which verifyPaymentSignature checks against our secret — never trusted as is;
 *   4. markPaid records the payment once (repeats are harmless) and only then queues the
 *      "thank you" SMS and email; Razorpay's webhook calls it too, for payments that finish after
 *      the customer closed the window;
 *   5. expireUnpaid cancels orders left unpaid for 30 minutes and puts their stock back.
 *
 * Settings (web/.env.local): RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET.
 * Without the first two, the checkout offers cash on delivery only.
 */

export const paymentsConfigured = () => !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
export const UNPAID_MINUTES = 30;

const hmac = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Razorpay signs `order_id|payment_id` with the key secret */
export function verifyPaymentSignature(razorpayOrderId: string, razorpayPaymentId: string, signature: string, secret = process.env.RAZORPAY_KEY_SECRET ?? "") {
  return !!secret && same(hmac(secret, `${razorpayOrderId}|${razorpayPaymentId}`), signature);
}

/** a webhook is signed over its raw body with the webhook secret */
export function verifyWebhookSignature(rawBody: string, signature: string, secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "") {
  return !!secret && !!signature && same(hmac(secret, rawBody), signature);
}

/** Ask Razorpay for a payment order of `amountPaise`, tied to our order number. */
export async function createRazorpayOrder(amountPaise: number, receipt: string): Promise<string> {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const r = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt, notes: { order: receipt } }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`Razorpay answered ${r.status}`);
  const j = (await r.json()) as { id?: string };
  if (!j.id) throw new Error("Razorpay sent no order id");
  return j.id;
}

/** Remember which Razorpay order belongs to our order (set once). */
export async function attachRazorpayOrder(db: DB, number: string, razorpayOrderId: string) {
  await db.update(order).set({ razorpayOrderId }).where(eq(order.number, number));
}

/** The Razorpay order already made for one of our orders (a retry after closing the payment window). */
export async function razorpayOrderFor(db: DB, number: string) {
  const [o] = await db.select({ id: order.razorpayOrderId, total: order.totalPaise, status: order.status, paymentStatus: order.paymentStatus }).from(order).where(eq(order.number, number)).limit(1);
  return o ?? null;
}

/**
 * A verified payment arrived: mark the order paid and queue its "thank you" messages — once.
 * A payment for an order that was already released (paid after 30 minutes) is recorded for staff
 * to refund or restore by hand; the order is not quietly brought back.
 */
export async function markPaid(db: DB, razorpayOrderId: string, razorpayPaymentId: string) {
  return db.transaction(async (tx) => {
    const [o] = await tx.select().from(order).where(eq(order.razorpayOrderId, razorpayOrderId)).limit(1).for("update");
    if (!o) throw new UserError("We could not find the order for this payment. Please contact us — you will not be charged twice.");
    if (o.paymentStatus === "paid") return { number: o.number, fresh: false };
    if (o.status === "cancelled") {
      await tx.update(order).set({ paymentStatus: "paid", razorpayPaymentId }).where(eq(order.id, o.id));
      await tx.insert(orderEvent).values({ orderId: o.id, status: null, note: `Paid online (${razorpayPaymentId}) after the order was released — refund it, or restore the order by hand` });
      return { number: o.number, fresh: false, late: true };
    }
    const [now] = await tx.update(order).set({ paymentStatus: "paid", razorpayPaymentId }).where(eq(order.id, o.id)).returning();
    await tx.insert(orderEvent).values({ orderId: o.id, status: null, note: `Paid online (${razorpayPaymentId})` });
    await queueOrderMessages(tx, now, "placed");
    return { number: o.number, fresh: true };
  });
}

/** Release online orders left unpaid: cancelled, stock back on the shelf. Run often; it is cheap. */
export async function expireUnpaid(db: DB, minutes = UNPAID_MINUTES, now = new Date()) {
  const before = new Date(now.getTime() - minutes * 60_000);
  const stale = await db
    .select({ id: order.id })
    .from(order)
    .where(and(eq(order.paymentMethod, "online"), eq(order.paymentStatus, "pending"), eq(order.status, "placed"), lt(order.createdAt, before)));
  for (const { id } of stale)
    await db.transaction(async (tx) => {
      const [o] = await tx.select().from(order).where(eq(order.id, id)).limit(1).for("update");
      if (!o || o.paymentStatus !== "pending" || o.status !== "placed") return; // paid or moved meanwhile
      await restock(tx, o.id);
      await tx.update(order).set({ status: "cancelled", paymentStatus: "failed" }).where(eq(order.id, o.id));
      await tx.insert(orderEvent).values({ orderId: o.id, status: "cancelled", note: `Online payment not completed within ${minutes} minutes — released` });
    });
  return stale.length;
}

/** Creating the Razorpay order failed: release ours at once, so its stock is not held. */
export async function abandonOnlineOrder(db: DB, number: string) {
  await db.transaction(async (tx) => {
    const [o] = await tx.select().from(order).where(eq(order.number, number)).limit(1).for("update");
    if (!o || o.paymentStatus !== "pending" || o.status !== "placed") return;
    await restock(tx, o.id);
    await tx.update(order).set({ status: "cancelled", paymentStatus: "failed" }).where(eq(order.id, o.id));
    await tx.insert(orderEvent).values({ orderId: o.id, status: "cancelled", note: "Online payment could not be started — released" });
  });
}
