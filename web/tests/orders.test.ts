import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { DB } from "@/database";
import { cartItem, newsletterSubscriber, order, orderItem, product, user } from "@/database/schema";
import { cancelOwnOrder, placeOrder, setOrderStatus } from "@/backend/services/orders";
import { deleteAccount, subscribeToNewsletter } from "@/backend/services/account";
import { UserError } from "@/backend/result";
import { customer, freshShop, key } from "./support/db";

/** The rules of an order, checked against a real PostgreSQL (in memory) for every test. */

let db: DB;
let close: () => Promise<void>;
let staffId: string;

beforeEach(async () => {
  ({ db, close } = await freshShop());
  staffId = "test-staff";
  await db.insert(user).values({ id: staffId, name: "Staff", email: "staff@example.com", role: "admin" });
});
afterEach(async () => close());

/** units left of one size, and in all sizes */
const left = async (slug: string, size: string) => (await db.select({ s: product.sizeStock }).from(product).where(eq(product.slug, slug)))[0].s[size];
const total = async (slug: string) => (await db.select({ s: product.stock }).from(product).where(eq(product.slug, slug)))[0].s;
/** set one size's stock (and the total with it), as the back office would */
async function setLeft(slug: string, size: string, n: number) {
  const [r] = await db.select().from(product).where(eq(product.slug, slug));
  const sizeStock = { ...r.sizeStock, [size]: n };
  await db.update(product).set({ sizeStock, stock: Object.values(sizeStock).reduce((a, b) => a + b, 0) }).where(eq(product.id, r.id));
}
const orderRow = async (number: string) => (await db.select().from(order).where(eq(order.number, number)))[0];

// two DRUK 01 pieces: one above the free-shipping line, one below it (every size opens with 10)
const PUFFER = "puffer-jacket-black"; // ₹5,999
const TEE = "logo-tee-black"; // ₹1,299
const line = (slug: string, size = "M", qty = 1) => ({ slug, size, qty });

describe("placing an order", () => {
  it("prices everything on the server and takes the stock from the size bought", async () => {
    const c = await customer(db);
    await db.insert(cartItem).values({ userId: c.buyer.id, productId: (await db.select().from(product).where(eq(product.slug, PUFFER)))[0].id, qty: 1, options: { size: "M" }, optionsKey: "M" });

    const r = await placeOrder(db, c.buyer, { lines: [{ ...line(PUFFER), giftWrap: true }], addressId: c.addressId, idempotencyKey: key() });

    const o = await orderRow(r.number);
    expect(r.number).toBe("DR-10001");
    expect(o.subtotalPaise).toBe(5_999_00);
    expect(o.extrasPaise).toBe(149 * 100);
    expect(o.shippingPaise).toBe(0); // above ₹4,000
    expect(o.totalPaise).toBe(o.subtotalPaise + o.extrasPaise);
    expect(o.shipTo.city).toBe("Chennai");
    expect(await left(PUFFER, "M")).toBe(9);
    expect(await left(PUFFER, "L")).toBe(10);
    expect(await total(PUFFER)).toBe(59);
    // the saved bag is emptied
    expect(await db.select().from(cartItem).where(eq(cartItem.userId, c.buyer.id))).toHaveLength(0);
  });

  it("keeps two sizes of one piece as two lines, each from its own size", async () => {
    const c = await customer(db);
    const r = await placeOrder(db, c.buyer, { lines: [line(TEE, "M", 2), line(TEE, "L", 1), line(TEE, "M", 1)], addressId: c.addressId, idempotencyKey: key() });
    const items = await db.select().from(orderItem).where(eq(orderItem.orderId, (await orderRow(r.number)).id));
    expect(items.map((i) => [i.options.size, i.qty]).sort()).toEqual([["L", 1], ["M", 3]]);
    expect(await left(TEE, "M")).toBe(7);
    expect(await left(TEE, "L")).toBe(9);
    expect(await total(TEE)).toBe(56);
  });

  it("uses today's price from the back office, whatever the browser thought", async () => {
    const c = await customer(db);
    await db.update(product).set({ pricePaise: 6_499_00 }).where(eq(product.slug, PUFFER));
    const r = await placeOrder(db, c.buyer, { lines: [line(PUFFER)], addressId: c.addressId, idempotencyKey: key() });
    expect((await orderRow(r.number)).subtotalPaise).toBe(6_499_00);
  });

  it("charges ₹250 shipping below ₹4,000", async () => {
    const c = await customer(db);
    const r = await placeOrder(db, c.buyer, { lines: [line(TEE)], addressId: c.addressId, idempotencyKey: key() });
    const o = await orderRow(r.number);
    expect(o.shippingPaise).toBe(250_00);
    expect(o.totalPaise).toBe(1_299_00 + 250_00);
  });

  it("refuses a piece the shop does not have", async () => {
    const c = await customer(db);
    await expect(placeOrder(db, c.buyer, { lines: [line("not-a-piece")], addressId: c.addressId, idempotencyKey: key() })).rejects.toThrow("no longer available");
  });

  it("makes one order from a double tap (same checkout key)", async () => {
    const c = await customer(db);
    const input = { lines: [line(PUFFER)], addressId: c.addressId, idempotencyKey: key() };
    const a = await placeOrder(db, c.buyer, input);
    const b = await placeOrder(db, c.buyer, input);
    expect(b.number).toBe(a.number);
    expect(b.fresh).toBe(false);
    expect(await left(PUFFER, "M")).toBe(9);
  });

  it("gives the last of a size to only one of two customers buying at the same moment", async () => {
    await setLeft(TEE, "M", 1);
    const [x, y] = [await customer(db), await customer(db)];
    const results = await Promise.allSettled([
      placeOrder(db, x.buyer, { lines: [line(TEE)], addressId: x.addressId, idempotencyKey: key() }),
      placeOrder(db, y.buyer, { lines: [line(TEE)], addressId: y.addressId, idempotencyKey: key() }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const lost = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(lost.reason).toBeInstanceOf(UserError);
    expect(String(lost.reason.message)).toMatch(/size M has just sold out/);
    expect(await left(TEE, "M")).toBe(0);
    expect(await left(TEE, "L")).toBe(10); // the other sizes are untouched
  });

  it("asks for more than is left of a size kindly", async () => {
    await setLeft(TEE, "S", 2);
    const c = await customer(db);
    await expect(placeOrder(db, c.buyer, { lines: [line(TEE, "S", 3)], addressId: c.addressId, idempotencyKey: key() })).rejects.toThrow(/Only 2 .* in size S left/);
    expect(await left(TEE, "S")).toBe(2);
  });

  it("asks for a size, and only a size the piece is made in", async () => {
    const c = await customer(db);
    await expect(placeOrder(db, c.buyer, { lines: [{ slug: TEE, qty: 1 }], addressId: c.addressId, idempotencyKey: key() })).rejects.toThrow(/size/);
    await expect(placeOrder(db, c.buyer, { lines: [line(TEE, "XXXL")], addressId: c.addressId, idempotencyKey: key() })).rejects.toThrow(/size/);
  });

  it("ignores options retired with the old shop (blouse, stitching) in a bag saved before", async () => {
    const c = await customer(db);
    const r = await placeOrder(db, c.buyer, { lines: [{ ...line(PUFFER), blouse: "with", stitching: true }], addressId: c.addressId, measurementId: crypto.randomUUID(), idempotencyKey: key() });
    const o = await orderRow(r.number);
    expect(o.extrasPaise).toBe(0);
    expect(o.totalPaise).toBe(5_999_00);
  });

  it("refuses a piece staff have taken off sale, and someone else's address", async () => {
    const [c, other] = [await customer(db), await customer(db)];
    await db.update(product).set({ active: false }).where(eq(product.slug, PUFFER));
    await expect(placeOrder(db, c.buyer, { lines: [line(PUFFER)], addressId: c.addressId, idempotencyKey: key() })).rejects.toThrow(/no longer available/);
    await expect(placeOrder(db, c.buyer, { lines: [line(TEE)], addressId: other.addressId, idempotencyKey: key() })).rejects.toThrow(/delivery address/);
  });

  it("will not sell a piece held back for review", async () => {
    const c = await customer(db);
    await expect(placeOrder(db, c.buyer, { lines: [line("knot-tee-black")], addressId: c.addressId, idempotencyKey: key() })).rejects.toThrow(/no longer available/);
  });
});

describe("moving an order along", () => {
  it("follows the real path of a parcel, and marks cash on delivery as paid on delivery", async () => {
    const c = await customer(db);
    const { number } = await placeOrder(db, c.buyer, { lines: [line(PUFFER)], addressId: c.addressId, idempotencyKey: key() });
    await expect(setOrderStatus(db, staffId, { number, status: "shipped" })).rejects.toThrow(/cannot become shipped/);
    for (const status of ["confirmed", "packed", "shipped", "delivered"]) await setOrderStatus(db, staffId, { number, status });
    const o = await orderRow(number);
    expect(o.status).toBe("delivered");
    expect(o.paymentStatus).toBe("paid");
  });

  it("puts the pieces back in their size when staff cancel", async () => {
    const c = await customer(db);
    const { number } = await placeOrder(db, c.buyer, { lines: [line(PUFFER, "L", 2), line(PUFFER, "S", 1)], addressId: c.addressId, idempotencyKey: key() });
    expect(await left(PUFFER, "L")).toBe(8);
    expect(await left(PUFFER, "S")).toBe(9);
    await setOrderStatus(db, staffId, { number, status: "cancelled", note: "Customer asked" });
    expect(await left(PUFFER, "L")).toBe(10);
    expect(await left(PUFFER, "S")).toBe(10);
    expect(await total(PUFFER)).toBe(60);
  });
});

describe("a customer cancelling", () => {
  it("can cancel their own order until it is confirmed", async () => {
    const c = await customer(db);
    const { number } = await placeOrder(db, c.buyer, { lines: [line(PUFFER)], addressId: c.addressId, idempotencyKey: key() });
    await cancelOwnOrder(db, c.buyer.id, number);
    expect((await orderRow(number)).status).toBe("cancelled");
    expect(await left(PUFFER, "M")).toBe(10);
  });

  it("cannot cancel once confirmed, nor touch someone else's order", async () => {
    const [c, other] = [await customer(db), await customer(db)];
    const { number } = await placeOrder(db, c.buyer, { lines: [line(PUFFER)], addressId: c.addressId, idempotencyKey: key() });
    await expect(cancelOwnOrder(db, other.buyer.id, number)).rejects.toThrow(/could not find/);
    await setOrderStatus(db, staffId, { number, status: "confirmed" });
    await expect(cancelOwnOrder(db, c.buyer.id, number)).rejects.toThrow(/being prepared/);
  });
});

describe("leaving and letters", () => {
  it("waits for orders on their way before deleting an account, and keeps the order in the books", async () => {
    const c = await customer(db);
    const { number } = await placeOrder(db, c.buyer, { lines: [line(PUFFER)], addressId: c.addressId, idempotencyKey: key() });
    await expect(deleteAccount(db, c.buyer.id)).rejects.toThrow(/on its way/);
    for (const status of ["confirmed", "packed", "shipped", "delivered"]) await setOrderStatus(db, staffId, { number, status });
    await deleteAccount(db, c.buyer.id);
    expect(await db.select().from(user).where(eq(user.id, c.buyer.id))).toHaveLength(0);
    const o = await orderRow(number);
    expect(o.userId).toBeNull();
    expect(o.totalPaise).toBeGreaterThan(0);
  });

  it("keeps one row per newsletter email, and ignores bots", async () => {
    await subscribeToNewsletter(db, { email: "Meera@Example.com" });
    await subscribeToNewsletter(db, { email: "meera@example.com" });
    await subscribeToNewsletter(db, { email: "bot@example.com", company: "Spam Ltd" });
    const rows = await db.select().from(newsletterSubscriber);
    expect(rows.map((r) => r.email)).toEqual(["meera@example.com"]);
  });
});
