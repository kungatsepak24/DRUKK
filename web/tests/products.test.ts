import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { eq } from "drizzle-orm";
import type { DB } from "@/database";
import { auditLog, cartItem, product, user, wishlistItem } from "@/database/schema";
import { addedProducts, catalogueChanges, deleteProduct, findProduct, restoreProduct, saveProduct, slugify } from "@/backend/services/products";
import { seedCatalogue } from "@/database/seed";
import { placeOrder } from "@/backend/services/orders";
import { readPhoto, savePhoto } from "@/backend/storage/photos";
import { UserError } from "@/backend/result";
import type { Photo } from "@/shared/catalog";
import { customer, freshShop, key } from "./support/db";

/** Adding pieces in the back office: their words, photos and address, and buying them. */

let db: DB;
let close: () => Promise<void>;
const staffId = "test-staff";
let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "dr-uploads-"));
  process.env.UPLOADS_DIR = dir;
});
afterAll(async () => {
  delete process.env.UPLOADS_DIR;
  await rm(dir, { recursive: true, force: true });
});
beforeEach(async () => {
  ({ db, close } = await freshShop());
  await db.insert(user).values({ id: staffId, name: "Staff", email: "staff@example.com", role: "admin" });
});
afterEach(async () => close());

const photo = (n = 1): Photo => {
  const id = `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  return { src: `/uploads/${id}.webp`, thumb: `/uploads/${id}-sm.webp`, w: 1200, h: 1500 };
};
const piece = (over: Record<string, unknown> = {}) => ({
  name: "Summit Hoodie — Navy",
  category: "winter",
  type: "hoodie",
  price: 3199,
  sizes: [
    { size: "S", stock: 1 },
    { size: "M", stock: 2 },
    { size: "L", stock: 0 },
  ],
  colour: "Navy with a bone print",
  colourFamily: "navy",
  blurb: "Navy hoodie with a bone mountain print across the chest.",
  details: ["Relaxed fit", "Kangaroo pocket"],
  photos: [photo(1), photo(2)],
  ...over,
});

describe("adding a piece", () => {
  it("stores its words, photos, price and stock, and the shop can find it", async () => {
    const r = await saveProduct(db, staffId, piece());
    expect(r).toEqual({ slug: "summit-hoodie-navy", created: true });
    const p = await findProduct(db, "summit-hoodie-navy");
    expect(p).toMatchObject({ name: "Summit Hoodie — Navy", category: "winter", type: "hoodie", price: 3199, stock: 3, added: true, hidden: false });
    expect(p?.sizes).toEqual(["S", "M", "L"]);
    expect(p?.sizeStock).toEqual({ S: 1, M: 2, L: 0 });
    expect(p?.photos).toHaveLength(2);
    expect(await addedProducts(db)).toHaveLength(1);
    // and staff can see who added it
    expect((await db.select().from(auditLog).where(eq(auditLog.action, "product.add"))).length).toBe(1);
  });

  it("gives every piece its own address, even with the same name as another", async () => {
    expect(slugify("Tenzin's Hoodie — Black & Bone!")).toBe("tenzin-s-hoodie-black-bone");
    await saveProduct(db, staffId, piece());
    expect((await saveProduct(db, staffId, piece())).slug).toBe("summit-hoodie-navy-2");
    // a launch piece's name is taken too
    expect((await saveProduct(db, staffId, piece({ name: "Essential Hoodie — Black" }))).slug).toBe("essential-hoodie-black-2");
  });

  it("keeps stock per size, and the total always matches", async () => {
    const { slug } = await saveProduct(db, staffId, piece({ name: "Cap — Bone", type: "accessory", category: "summer", sizes: [{ size: "One size", stock: 12 }] }));
    const [row] = await db.select().from(product).where(eq(product.slug, slug));
    expect(row.sizeStock).toEqual({ "One size": 12 });
    expect(row.stock).toBe(12);
  });

  it("asks for what it needs: a photo, a price, a colour, a kind, a size", async () => {
    await expect(saveProduct(db, staffId, piece({ photos: [] }))).rejects.toThrow("at least one photo");
    await expect(saveProduct(db, staffId, piece({ price: undefined }))).rejects.toThrow();
    await expect(saveProduct(db, staffId, piece({ colourFamily: undefined }))).rejects.toThrow();
    await expect(saveProduct(db, staffId, piece({ type: "saree" }))).rejects.toThrow();
    await expect(saveProduct(db, staffId, piece({ sizes: [] }))).rejects.toThrow("at least one size");
    await expect(saveProduct(db, staffId, piece({ sizes: [{ size: "M", stock: 1 }, { size: "m", stock: 2 }] }))).rejects.toThrow("Each size only once");
  });

  it("accepts only photos this site stored itself", async () => {
    const evil = { src: "/uploads/../../.env.local", thumb: "/uploads/x-sm.webp", w: 1, h: 1 };
    await expect(saveProduct(db, staffId, piece({ photos: [evil] }))).rejects.toThrow();
    await expect(saveProduct(db, staffId, piece({ photos: [{ ...photo(), src: "https://elsewhere.example/a.webp" }] }))).rejects.toThrow();
  });

  it("changes an added piece in place, keeping its address", async () => {
    const { slug } = await saveProduct(db, staffId, piece());
    await saveProduct(db, staffId, piece({ slug, name: "Summit Hoodie — Navy (new print)", price: 3499, photos: [photo(3)] }));
    const p = await findProduct(db, slug);
    expect(p).toMatchObject({ slug: "summit-hoodie-navy", name: "Summit Hoodie — Navy (new print)", price: 3499 });
    expect(p?.photos?.[0].src).toBe(photo(3).src);
  });

  it("edits a launch piece: new words win, its photo stays until new ones are uploaded", async () => {
    const launch = "essential-hoodie-black";
    await saveProduct(db, staffId, piece({ slug: launch, name: "Essential Hoodie — Black", blurb: "Our own words for the hoodie.", photos: [] }));
    let p = await findProduct(db, launch);
    expect(p).toMatchObject({ blurb: "Our own words for the hoodie.", price: 3199, edited: true });
    expect(p?.photos?.[0].src).toMatch(/^\/media\/druk\/products\/essential-hoodie-black\.webp/);
    await saveProduct(db, staffId, piece({ slug: launch, name: "Essential Hoodie — Black", photos: [photo(7)] }));
    p = await findProduct(db, launch);
    expect(p?.photos?.[0].src).toBe(photo(7).src);
    // the storefront hears about it
    expect((await catalogueChanges(db)).pieces.map((x) => x.slug)).toContain(launch);
  });

  it("hides a switched-off piece from the shop but keeps it for old orders", async () => {
    const { slug } = await saveProduct(db, staffId, piece({ active: false }));
    expect((await findProduct(db, slug))?.hidden).toBe(true);
  });
});

describe("deleting a piece", () => {
  it("takes it out of the shop, bags and wishlists, keeps it for old orders, and can bring it back", async () => {
    const c = await customer(db);
    const [row] = await db.select().from(product).where(eq(product.slug, "logo-tee-black"));
    await db.insert(cartItem).values({ userId: c.buyer.id, productId: row.id, qty: 1, options: { size: "M" }, optionsKey: "M" });
    await db.insert(wishlistItem).values({ userId: c.buyer.id, productId: row.id });
    await placeOrder(db, c.buyer, { lines: [{ slug: "logo-tee-black", size: "M", qty: 1 }], addressId: c.addressId, idempotencyKey: key() });

    await deleteProduct(db, staffId, "logo-tee-black");
    expect(await findProduct(db, "logo-tee-black")).toBeNull();
    expect((await findProduct(db, "logo-tee-black", { includeDeleted: true }))?.name).toBe("Logo Tee — Black");
    expect((await catalogueChanges(db)).gone).toEqual(["logo-tee-black"]);
    expect(await db.select().from(cartItem).where(eq(cartItem.productId, row.id))).toHaveLength(0);
    expect(await db.select().from(wishlistItem).where(eq(wishlistItem.productId, row.id))).toHaveLength(0);
    await expect(placeOrder(db, c.buyer, { lines: [{ slug: "logo-tee-black", size: "M", qty: 1 }], addressId: c.addressId, idempotencyKey: key() })).rejects.toThrow("no longer available");

    // restarting the site does not bring a deleted launch piece back
    await seedCatalogue(db);
    expect(await findProduct(db, "logo-tee-black")).toBeNull();

    await restoreProduct(db, staffId, "logo-tee-black");
    expect((await findProduct(db, "logo-tee-black"))?.hidden).toBe(false);
    expect((await db.select().from(auditLog).where(eq(auditLog.entityId, "logo-tee-black"))).map((a) => a.action).sort()).toEqual(["product.delete", "product.restore"]);
  });

  it("deletes an added piece too", async () => {
    const { slug } = await saveProduct(db, staffId, piece());
    await deleteProduct(db, staffId, slug);
    expect(await addedProducts(db)).toHaveLength(0);
    await expect(deleteProduct(db, staffId, slug)).rejects.toBeInstanceOf(UserError);
  });
});

describe("buying an added piece", () => {
  it("works like any other piece: priced from the database, stock taken from its size", async () => {
    const { slug } = await saveProduct(db, staffId, piece({ price: 5200 }));
    const c = await customer(db);
    await expect(placeOrder(db, c.buyer, { lines: [{ slug, qty: 1 }], addressId: c.addressId, idempotencyKey: key() })).rejects.toThrow("size");
    await expect(placeOrder(db, c.buyer, { lines: [{ slug, qty: 1, size: "L" }], addressId: c.addressId, idempotencyKey: key() })).rejects.toThrow("sold out");
    const r = await placeOrder(db, c.buyer, { lines: [{ slug, qty: 1, size: "S" }], addressId: c.addressId, idempotencyKey: key() });
    expect(r.total).toBe(5200_00);
    const [row] = await db.select().from(product).where(eq(product.slug, slug));
    expect(row.sizeStock).toEqual({ S: 0, M: 2, L: 0 });
    expect(row.stock).toBe(2);
  });

  it("cannot be bought once switched off", async () => {
    const { slug } = await saveProduct(db, staffId, piece({ active: false }));
    const c = await customer(db);
    await expect(placeOrder(db, c.buyer, { lines: [{ slug, size: "M", qty: 1 }], addressId: c.addressId, idempotencyKey: key() })).rejects.toThrow("no longer available");
  });
});

describe("photo uploads", () => {
  it("turns a big phone photo into a large and a small WebP", async () => {
    const jpeg = await sharp({ create: { width: 3000, height: 4000, channels: 3, background: "#0c5a3c" } }).jpeg().toBuffer();
    const ph = await savePhoto(new Blob([new Uint8Array(jpeg)]));
    expect(ph.w).toBeLessThanOrEqual(1600);
    expect(ph.h).toBeLessThanOrEqual(2000);
    expect(ph.src).toMatch(/^\/uploads\/[a-f0-9-]{36}\.webp$/);
    const big = await readPhoto(ph.src.replace("/uploads/", ""));
    const small = await readPhoto(ph.thumb.replace("/uploads/", ""));
    expect((await sharp(big!).metadata()).format).toBe("webp");
    expect((await sharp(small!).metadata()).width).toBeLessThanOrEqual(640);
    expect(await readdir(dir)).toHaveLength(2);
  });

  it("refuses files that are not photos, and names that are not ours", async () => {
    await expect(savePhoto(new Blob(["not a picture"]))).rejects.toThrow("not a photo");
    expect(await readPhoto("../../.env.local")).toBeNull();
    expect(await readPhoto("00000000-0000-4000-8000-000000000999.webp")).toBeNull();
  });
});
