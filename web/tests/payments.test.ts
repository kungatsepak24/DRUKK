import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { DB } from "@/database";
import { order, orderMessage, product, user } from "@/database/schema";
import { orderForTracking, placeOrder, setOrderStatus } from "@/backend/services/orders";
import { attachRazorpayOrder, expireUnpaid, markPaid, verifyPaymentSignature, verifyWebhookSignature } from "@/backend/services/payments";
import { orderLink } from "@/backend/services/notifications";
import { UserError } from "@/backend/result";
import { customer, freshShop, key } from "./support/db";

/** Guests, online payments and tracking — the rules that touch money, checked against a real PostgreSQL. */

let db: DB;
let close: () => Promise<void>;
const staffId = "test-staff";
beforeEach(async () => {
  ({ db, close } = await freshShop());
  await db.insert(user).values({ id: staffId, name: "Staff", email: "staff@example.com", role: "admin" });
});
afterEach(async () => close());

const TEE = "logo-tee-black"; // ₹1,299
const line = { slug: TEE, size: "M", qty: 1 };
const guest = {
  address: { fullName: "Tenzin Dolma", phone: "98765 43210", line1: "12 Jogiwara Road", city: "Dharamshala", state: "Himachal Pradesh", pincode: "176219" },
  email: "Tenzin@Example.com",
};
const row = async (number: string) => (await db.select().from(order).where(eq(order.number, number)))[0];
const messagesOf = async (number: string) => db.select().from(orderMessage).where(eq(orderMessage.orderId, (await row(number)).id));
const left = async (size = "M") => (await db.select({ s: product.sizeStock }).from(product).where(eq(product.slug, TEE)))[0].s[size];

describe("a guest checking out", () => {
  it("places an order without an account, and hears about it", async () => {
    const r = await placeOrder(db, null, { lines: [line], guest, idempotencyKey: key() });
    const o = await row(r.number);
    expect(o.userId).toBeNull();
    expect(o.contactPhone).toBe("+919876543210");
    expect(o.contactEmail).toBe("tenzin@example.com");
    expect(o.shipTo.city).toBe("Dharamshala");
    expect(o.totalPaise).toBe(1_299_00 + 250_00);
    expect(await left()).toBe(9);
    const msgs = await messagesOf(r.number);
    expect(msgs.map((m) => m.channel).sort()).toEqual(["email", "sms"]);
    // a guest follows the order on the tracking page, not an account page
    expect(msgs[0].body).toContain(`/track?n=${r.number}`);
    expect(orderLink(o)).toContain("/track?n=");
  });

  it("makes one order from a double tap, even at the same moment", async () => {
    const input = { lines: [line], guest, idempotencyKey: key() };
    const [a, b] = await Promise.all([placeOrder(db, null, input), placeOrder(db, null, input)]);
    expect(a.number).toBe(b.number);
    expect(await db.select().from(order)).toHaveLength(1);
    expect(await left()).toBe(9);
  });

  it("needs an address, and cannot borrow a saved one", async () => {
    const c = await customer(db);
    await expect(placeOrder(db, null, { lines: [line], idempotencyKey: key() })).rejects.toThrow(/where to deliver/);
    await expect(placeOrder(db, null, { lines: [line], addressId: c.addressId, idempotencyKey: key() })).rejects.toThrow(/where to deliver/);
    await expect(placeOrder(db, null, { lines: [line], guest: { address: { ...guest.address, pincode: "012345" } }, idempotencyKey: key() })).rejects.toThrow(/PIN/);
  });
});

describe("paying online", () => {
  const SECRET = "test-secret-key";
  const sign = (orderId: string, paymentId: string) => createHmac("sha256", SECRET).update(`${orderId}|${paymentId}`).digest("hex");

  async function onlineOrder() {
    const r = await placeOrder(db, null, { lines: [line], guest, paymentMethod: "online", idempotencyKey: key() }, { online: true });
    await attachRazorpayOrder(db, r.number, `order_TEST${r.number.slice(3)}`);
    return { ...r, rzp: `order_TEST${r.number.slice(3)}` };
  }

  it("is refused while online payments are not set up", async () => {
    await expect(placeOrder(db, null, { lines: [line], guest, paymentMethod: "online", idempotencyKey: key() })).rejects.toThrow(/not available yet/);
  });

  it("holds the stock but thanks nobody until the payment is verified", async () => {
    const r = await onlineOrder();
    const o = await row(r.number);
    expect(o.paymentMethod).toBe("online");
    expect(o.paymentStatus).toBe("pending");
    expect(await left()).toBe(9);
    expect(await messagesOf(r.number)).toHaveLength(0);
  });

  it("checks Razorpay's signature against the secret", () => {
    expect(verifyPaymentSignature("order_A1", "pay_B2", sign("order_A1", "pay_B2"), SECRET)).toBe(true);
    expect(verifyPaymentSignature("order_A1", "pay_OTHER", sign("order_A1", "pay_B2"), SECRET)).toBe(false);
    expect(verifyPaymentSignature("order_A1", "pay_B2", sign("order_A1", "pay_B2"), "")).toBe(false); // no secret, no trust
    const body = JSON.stringify({ event: "payment.captured" });
    expect(verifyWebhookSignature(body, createHmac("sha256", "wh").update(body).digest("hex"), "wh")).toBe(true);
    expect(verifyWebhookSignature(body + " ", createHmac("sha256", "wh").update(body).digest("hex"), "wh")).toBe(false);
  });

  it("records the payment once, and only then sends the thank-you", async () => {
    const r = await onlineOrder();
    expect((await markPaid(db, r.rzp, "pay_ONE111")).fresh).toBe(true);
    expect((await markPaid(db, r.rzp, "pay_ONE111")).fresh).toBe(false); // the window and the webhook both report it
    const o = await row(r.number);
    expect(o.paymentStatus).toBe("paid");
    expect(o.razorpayPaymentId).toBe("pay_ONE111");
    const msgs = await messagesOf(r.number);
    expect(msgs.filter((m) => m.event === "placed")).toHaveLength(2);
    expect(msgs.find((m) => m.channel === "sms")!.body).not.toContain("cash on delivery");
  });

  it("refuses a payment for an order it does not know", async () => {
    await expect(markPaid(db, "order_NOPE000", "pay_X00000")).rejects.toBeInstanceOf(UserError);
  });

  it("releases an order left unpaid, and puts its stock back", async () => {
    const r = await onlineOrder();
    expect(await expireUnpaid(db)).toBe(0); // not yet
    expect(await expireUnpaid(db, 30, new Date(Date.now() + 31 * 60_000))).toBe(1);
    const o = await row(r.number);
    expect(o.status).toBe("cancelled");
    expect(o.paymentStatus).toBe("failed");
    expect(await left()).toBe(10);
    // a payment arriving after that is kept for staff to refund, not quietly un-cancelled
    expect((await markPaid(db, r.rzp, "pay_LATE00")).late).toBe(true);
    expect((await row(r.number)).status).toBe("cancelled");
  });

  it("cannot be confirmed by staff before it is paid", async () => {
    const r = await onlineOrder();
    await expect(setOrderStatus(db, staffId, { number: r.number, status: "confirmed" })).rejects.toThrow(/waiting for its online payment/);
    await markPaid(db, r.rzp, "pay_TWO222");
    await setOrderStatus(db, staffId, { number: r.number, status: "confirmed" });
    expect((await row(r.number)).status).toBe("confirmed");
  });
});

describe("following an order without signing in", () => {
  it("needs the order number and the phone it was placed with", async () => {
    const r = await placeOrder(db, null, { lines: [line], guest, idempotencyKey: key() });
    const t = await orderForTracking(db, { number: r.number.toLowerCase(), phone: "+91 98765 43210" });
    expect(t).toMatchObject({ number: r.number, status: "placed", city: "Dharamshala" });
    expect(t.items).toEqual([{ name: "Logo Tee — Black", qty: 1, size: "M", slug: TEE }]);
    expect(JSON.stringify(t)).not.toContain("Jogiwara"); // no street address
    await expect(orderForTracking(db, { number: r.number, phone: "91234 56789" })).rejects.toThrow(/could not find/);
    await expect(orderForTracking(db, { number: "DR-99999", phone: "98765 43210" })).rejects.toThrow(/could not find/);
  });
});
