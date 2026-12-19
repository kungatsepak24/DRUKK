import "server-only";
import { and, asc, eq, inArray, lt, or, sql } from "drizzle-orm";
import type { DB } from "@/database";
import { orderMessage, type order } from "@/database/schema";
import { sendEmail, sendSms } from "@/backend/messaging/messaging";
import { STATUS_LABEL, type OrderStatus } from "@/shared/orders";

/**
 * Telling the customer, automatically, at every step of their order.
 *
 * How it works (the "transactional outbox" pattern used by large shops):
 *   1. When an order changes (placed, confirmed, shipped, out for delivery, delivered,
 *      cancelled, returned), the words for their SMS and email are written into the
 *      `order_message` table IN THE SAME TRANSACTION as the change. If the change fails, no
 *      message exists; if it succeeds, the message cannot be forgotten.
 *   2. Right after, `sendWaiting()` sends what is waiting, and marks each one sent or failed.
 *   3. A failed message is tried again later (after 2, 4, 8, 16 minutes; five tries in all)
 *      whenever the shop is busy: the next order, the next status change, or staff opening
 *      the back office. Staff see every message, and its fate, on the order.
 */

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
type OrderRow = typeof order.$inferSelect;

/** the steps they hear about — packing is our own business */
export const TOLD: OrderStatus[] = ["placed", "confirmed", "shipped", "out_for_delivery", "delivered", "cancelled", "returned"];
export const MAX_ATTEMPTS = 5;

const siteUrl = () => (process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
/** SMS keep to plain characters (one SMS is 160 of them), so "Rs." rather than "₹" */
const rs = (paise: number) => `Rs.${(paise / 100).toLocaleString("en-IN")}`;
const inr = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const SIGN = "\n\n— DRUK";

/** where an order can be followed: the account page, or — for a guest — the tracking page */
export const orderLink = (o: Pick<OrderRow, "number" | "userId">) => (o.userId ? `${siteUrl()}/account/orders/${o.number}` : `${siteUrl()}/track?n=${o.number}`);

/** What they are told at each step: a short SMS, and a warmer email. */
export function wordsFor(o: OrderRow, event: OrderStatus, note?: string | null) {
  const link = orderLink(o);
  const cashDue = o.paymentMethod === "cod" && o.paymentStatus !== "paid";
  const hi = `Hello ${o.shipTo.fullName.split(" ")[0]},\n\n`;
  const n = o.number;
  const why = note ? `\n${note}` : "";
  switch (event) {
    case "placed":
      return {
        sms: `DRUK: thank you! Order ${n} is placed. Total ${rs(o.totalPaise)}${cashDue ? ", cash on delivery" : ""}. Follow it: ${link}`,
        subject: `Your DRUK order ${n} is placed`,
        email: `${hi}Thank you — your order ${n} is placed.\nTotal ${inr(o.totalPaise)}${cashDue ? ", to be paid in cash on delivery" : ""}.\n\nWe will call to confirm it, then write to you at every step — when it ships, when it is out for delivery and when it reaches you.\nFollow it any time: ${link}${SIGN}`,
      };
    case "confirmed":
      return {
        sms: `DRUK: order ${n} is confirmed. We are preparing your piece with care. ${link}`,
        subject: `Order ${n} is confirmed`,
        email: `${hi}Your order ${n} is confirmed, and we are preparing it with care.${why}\n\nFollow it: ${link}${SIGN}`,
      };
    case "shipped":
      return {
        sms: `DRUK: order ${n} is on its way! ${o.trackingUrl ? `Track it: ${o.trackingUrl}` : `Follow it: ${link}`}`,
        subject: `Order ${n} is on its way`,
        email: `${hi}Your order ${n} has left the boutique and is on its way to ${o.shipTo.city}.${o.trackingUrl ? `\nTrack the parcel: ${o.trackingUrl}` : ""}${why}\n\nFollow it: ${link}${SIGN}`,
      };
    case "out_for_delivery":
      return {
        sms: `DRUK: order ${n} is out for delivery today.${cashDue ? ` Please keep ${rs(o.totalPaise)} ready (cash on delivery).` : ""}`,
        subject: `Order ${n} is out for delivery today`,
        email: `${hi}Your order ${n} is out for delivery today and will reach you soon.${cashDue ? `\nPlease keep ${inr(o.totalPaise)} ready — it is cash on delivery.` : ""}${why}${SIGN}`,
      };
    case "delivered":
      return {
        sms: `DRUK: order ${n} is delivered. Thank you for choosing us - wear it in joy! ${link}`,
        subject: `Order ${n} is delivered`,
        email: `${hi}Your order ${n} has been delivered. We hope you love it — and that it is worn on many happy days.\n\nIf anything is not right, simply reply to this email.${SIGN}`,
      };
    case "cancelled":
      return {
        sms: `DRUK: order ${n} is cancelled.${note ? ` ${note}.` : ""} Any questions? ${link}`,
        subject: `Order ${n} is cancelled`,
        email: `${hi}Your order ${n} has been cancelled.${why}\n\nIf this is a surprise, or you would like help choosing again, simply reply to this email.${SIGN}`,
      };
    case "returned":
      return {
        sms: `DRUK: we have received the return of order ${n}. ${link}`,
        subject: `We have received your return of ${n}`,
        email: `${hi}We have received the return of your order ${n}.${o.paymentStatus === "refunded" ? " Your refund is on its way." : ""}${why}${SIGN}`,
      };
    default:
      return null;
  }
}

/**
 * Write the messages for this step of the order — call it inside the transaction that makes
 * the change, with the order as it is AFTER the change. A step is told once, however often
 * the change is retried.
 */
export async function queueOrderMessages(tx: Tx | DB, o: OrderRow, event: OrderStatus, note?: string | null) {
  if (!TOLD.includes(event)) return;
  const w = wordsFor(o, event, note);
  if (!w) return;
  const vars = { number: o.number, status: STATUS_LABEL[event].toLowerCase(), link: orderLink(o) };
  const rows: (typeof orderMessage.$inferInsert)[] = [{ orderId: o.id, event, channel: "sms", to: o.contactPhone, body: w.sms, vars }];
  if (o.contactEmail) rows.push({ orderId: o.id, event, channel: "email", to: o.contactEmail, subject: w.subject, body: w.email });
  await tx.insert(orderMessage).values(rows).onConflictDoNothing();
}

export type Sender = {
  sms: (to: string, body: string, vars: Record<string, string>) => Promise<void>;
  email: (to: string, subject: string, body: string) => Promise<void>;
};
const providers: Sender = { sms: sendSms, email: (to, subject, body) => sendEmail(to, subject, body) };

/** a failed message waits 2, 4, 8, 16 minutes before its next try; one stuck "sending" for 10 minutes is tried again */
const due = () =>
  or(
    eq(orderMessage.state, "pending"),
    and(eq(orderMessage.state, "failed"), lt(orderMessage.attempts, MAX_ATTEMPTS), sql`${orderMessage.lockedAt} < now() - interval '1 minute' * power(2, ${orderMessage.attempts})`),
    and(eq(orderMessage.state, "sending"), sql`${orderMessage.lockedAt} < now() - interval '10 minutes'`),
  );

/**
 * Send every message that is waiting. Safe to call from anywhere, as often as you like, even
 * twice at the same moment: each message is claimed by one caller before it is sent.
 */
export async function sendWaiting(db: DB, send: Sender = providers, limit = 25) {
  const waiting = await db.select({ id: orderMessage.id }).from(orderMessage).where(due()).orderBy(asc(orderMessage.createdAt)).limit(limit);
  let sent = 0;
  let failed = 0;
  for (const { id } of waiting) {
    const [m] = await db
      .update(orderMessage)
      .set({ state: "sending", lockedAt: new Date(), attempts: sql`${orderMessage.attempts} + 1` })
      .where(and(eq(orderMessage.id, id), due()))
      .returning();
    if (!m) continue; // another caller took it
    try {
      if (m.channel === "sms") await send.sms(m.to, m.body, m.vars);
      else await send.email(m.to, m.subject ?? "DRUK", m.body);
      await db.update(orderMessage).set({ state: "sent", sentAt: new Date(), lastError: null }).where(eq(orderMessage.id, m.id));
      sent++;
    } catch (e) {
      await db
        .update(orderMessage)
        .set({ state: "failed", lastError: (e instanceof Error ? e.message : String(e)).slice(0, 300) })
        .where(eq(orderMessage.id, m.id));
      failed++;
    }
  }
  return { sent, failed };
}

/** the messages of one order, for the back office */
export async function messagesFor(db: DB, orderId: string) {
  const rows = await db.select().from(orderMessage).where(inArray(orderMessage.orderId, [orderId])).orderBy(asc(orderMessage.createdAt));
  return rows.map((m) => ({
    id: m.id,
    event: m.event,
    channel: m.channel,
    to: m.to,
    state: m.state,
    attempts: m.attempts,
    lastError: m.lastError,
    sentAt: m.sentAt?.toISOString() ?? null,
    createdAt: m.createdAt.toISOString(),
  }));
}
