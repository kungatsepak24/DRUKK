import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import type { DB } from "@/database";
import { orderMessage, product, user } from "@/database/schema";
import { cancelOwnOrder, listOrders, placeOrder, setOrderStatus } from "@/backend/services/orders";
import { sendWaiting, type Sender } from "@/backend/services/notifications";
import { UserError } from "@/backend/result";
import { customer, freshShop, key } from "./support/db";

/** The customer hears about every step of their order — once, and reliably. */

let db: DB;
let close: () => Promise<void>;
const staffId = "test-staff";

beforeEach(async () => {
  ({ db, close } = await freshShop());
  await db.insert(user).values({ id: staffId, name: "Staff", email: "staff@example.com", role: "admin" });
});
afterEach(async () => close());

/** a pretend SMS / email company that remembers what it was asked to send */
function fakeSender(fail = false) {
  const sent: { channel: "sms" | "email"; to: string; text: string }[] = [];
  const send: Sender = {
    sms: async (to, body) => {
      if (fail) throw new Error("SMS company is down");
      sent.push({ channel: "sms", to, text: body });
    },
    email: async (to, subject, body) => {
      if (fail) throw new Error("Email company is down");
      sent.push({ channel: "email", to, text: `${subject}\n${body}` });
    },
  };
  return { send, sent };
}

const messages = (event?: string) => db.select().from(orderMessage).where(event ? sql`${orderMessage.event} = ${event}` : undefined);

async function anOrder(slug = "logo-tee-black") {
  const c = await customer(db);
  const r = await placeOrder(db, c.buyer, { lines: [{ slug, size: "M", qty: 1 }], addressId: c.addressId, idempotencyKey: key() });
  return { c, number: r.number };
}

describe("messages to the customer", () => {
  it("queues a thank-you SMS and email with the order, in the same transaction", async () => {
    const { c, number } = await anOrder();
    const rows = await messages("placed");
    expect(rows.map((r) => r.channel).sort()).toEqual(["email", "sms"]);
    const sms = rows.find((r) => r.channel === "sms")!;
    expect(sms.to).toBe(c.buyer.phone);
    expect(sms.body).toContain(number);
    expect(sms.body).toContain("Rs.1,549"); // plain characters for SMS
    expect(sms.body).toContain("cash on delivery");
    expect(sms.vars).toMatchObject({ number, status: "order placed" });
    expect(rows.find((r) => r.channel === "email")!.to).toBe(c.buyer.email);
  });

  it("tells them when it ships (with the tracking link), is out for delivery, and is delivered", async () => {
    const { number } = await anOrder();
    await setOrderStatus(db, staffId, { number, status: "confirmed", note: "Called her, prefers evenings" });
    await setOrderStatus(db, staffId, { number, status: "packed" });
    await setOrderStatus(db, staffId, { number, status: "shipped", trackingUrl: "https://track.example.com/AB123" });
    await setOrderStatus(db, staffId, { number, status: "out_for_delivery" });
    await setOrderStatus(db, staffId, { number, status: "delivered" });

    const events = new Set((await messages()).map((m) => m.event));
    expect([...events].sort()).toEqual(["confirmed", "delivered", "out_for_delivery", "placed", "shipped"]);
    // packing is our own business
    expect(events.has("packed")).toBe(false);
    // the staff note stays in our history
    expect((await messages("confirmed")).every((m) => !m.body.includes("evenings"))).toBe(true);
    expect((await messages("shipped")).find((m) => m.channel === "sms")!.body).toContain("https://track.example.com/AB123");
    expect((await messages("out_for_delivery")).find((m) => m.channel === "sms")!.body).toContain("keep Rs.1,549 ready");
  });

  it("only allows out-for-delivery once the parcel has shipped", async () => {
    const { number } = await anOrder();
    await expect(setOrderStatus(db, staffId, { number, status: "out_for_delivery" })).rejects.toBeInstanceOf(UserError);
  });

  it("confirms their own cancellation", async () => {
    const { c, number } = await anOrder();
    await cancelOwnOrder(db, c.buyer.id, number);
    const sms = (await messages("cancelled")).find((m) => m.channel === "sms")!;
    expect(sms.body).toContain("at your request");
  });

  it("sends every waiting message once, and never twice", async () => {
    await anOrder();
    const { send, sent } = fakeSender();
    expect(await sendWaiting(db, send)).toEqual({ sent: 2, failed: 0 });
    expect(await sendWaiting(db, send)).toEqual({ sent: 0, failed: 0 });
    expect(sent).toHaveLength(2);
    expect((await messages()).every((m) => m.state === "sent" && m.sentAt)).toBe(true);
  });

  it("sends each message only once even when two senders run at the same moment", async () => {
    await anOrder();
    await anOrder("puffer-jacket-black");
    const { send, sent } = fakeSender();
    await Promise.all([sendWaiting(db, send), sendWaiting(db, send), sendWaiting(db, send)]);
    expect(sent).toHaveLength(4);
  });

  it("keeps a failed message and tries again later — not straight away", async () => {
    await anOrder();
    const down = fakeSender(true);
    expect(await sendWaiting(db, down.send)).toEqual({ sent: 0, failed: 2 });
    const [m] = await messages();
    expect(m.state).toBe("failed");
    expect(m.attempts).toBe(1);
    expect(m.lastError).toContain("is down");

    // the company is back, but the message waits its turn (2 minutes after a first failure)
    const up = fakeSender();
    expect(await sendWaiting(db, up.send)).toEqual({ sent: 0, failed: 0 });

    // …and goes once its turn comes
    await db.update(orderMessage).set({ lockedAt: new Date(Date.now() - 3 * 60_000) });
    expect(await sendWaiting(db, up.send)).toEqual({ sent: 2, failed: 0 });
    expect((await messages()).every((x) => x.state === "sent")).toBe(true);
  });

  it("gives up after five tries, so a wrong number is not texted forever", async () => {
    await anOrder();
    await db.update(orderMessage).set({ state: "failed", attempts: 5, lockedAt: new Date(0) });
    const { send, sent } = fakeSender();
    await sendWaiting(db, send);
    expect(sent).toHaveLength(0);
  });

  it("never sends for an order that was not placed", async () => {
    const c = await customer(db);
    // the second piece has just sold out, so the whole order is turned back
    await db.update(product).set({ sizeStock: { XS: 10, S: 10, M: 0, L: 10, XL: 10, XXL: 10 }, stock: 50 }).where(eq(product.slug, "logo-tee-black"));
    const lines = [{ slug: "puffer-jacket-black", size: "M", qty: 1 }, { slug: "logo-tee-black", size: "M", qty: 1 }];
    await expect(placeOrder(db, c.buyer, { lines, addressId: c.addressId, idempotencyKey: key() })).rejects.toBeInstanceOf(UserError);
    expect(await messages()).toHaveLength(0);
  });
});

describe("their list of orders", () => {
  it("shows each order's finest piece and how many pieces it has", async () => {
    const c = await customer(db);
    await placeOrder(db, c.buyer, { lines: [{ slug: "logo-tee-black", size: "M", qty: 2 }, { slug: "puffer-jacket-black", size: "L", qty: 1 }], addressId: c.addressId, idempotencyKey: key() });
    const [o] = await listOrders(db, c.buyer.id);
    expect(o.firstSlug).toBe("puffer-jacket-black");
    expect(o.pieces).toBe(3);
    // and nobody else's
    const other = await customer(db);
    expect(await listOrders(db, other.buyer.id)).toEqual([]);
    expect((await db.select().from(orderMessage).where(eq(orderMessage.to, other.buyer.phone))).length).toBe(0);
  });
});
