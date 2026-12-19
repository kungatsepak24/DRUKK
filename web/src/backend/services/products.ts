import "server-only";
import { and, desc, eq, isNotNull, isNull, ne, or } from "drizzle-orm";
import type { DB } from "@/database";
import { auditLog, cartItem, product, wishlistItem } from "@/database/schema";
import { productBySlug, type ColourFamily, type Photo, type Product, type ProductType } from "@/shared/catalog";
import { UserError } from "@/backend/result";
import { productInput } from "@/backend/validation";

/**
 * Every piece in the shop, as staff manage it in the back office.
 *
 *  - Launch pieces: DRUK 01, written in src/shared/druk01.ts. Staff may edit one — its new
 *    words and photos are kept in its `product` row and win over the catalogue.
 *  - Added pieces: created in the back office; they live entirely in the `product` table.
 *  - Deleting (either kind) hides the piece from the shop and the product list, but keeps its
 *    row so old orders still show it — and so it can be restored.
 *
 * Both kinds come out of here in the same shape (`Product`), so the shop treats them alike.
 */

type Row = typeof product.$inferSelect;

/** staff have written this row's words (an added piece, or an edited launch piece) */
const hasOwnWords = (r: Row) => r.added || r.blurb !== null;

/** a row, as the shop sees it — the catalogue's piece with staff's changes on top */
export function toProduct(r: Row, built = productBySlug(r.slug)): Product {
  const base: Product = built ?? { slug: r.slug, name: r.name, category: r.category, type: r.type as ProductType, price: 0, colour: "", colourFamily: "black", blurb: "", details: [], sizes: [], sizeStock: {}, stock: 0 };
  const own = hasOwnWords(r);
  const photos = r.photos?.length ? r.photos : undefined;
  const sizes = r.sizes?.length ? r.sizes : base.sizes;
  return {
    ...base,
    name: r.name,
    price: r.pricePaise / 100,
    // stock always comes from the database, size by size
    sizes,
    sizeStock: Object.fromEntries(sizes.map((s) => [s, r.sizeStock?.[s] ?? 0])),
    stock: r.stock,
    ...(own && {
      category: r.category,
      type: r.type as ProductType,
      colour: r.colour ?? "",
      colourFamily: (r.colourFamily as ColourFamily | null) ?? base.colourFamily,
      blurb: r.blurb ?? "",
      details: r.details ?? [],
    }),
    // uploaded photos replace a launch piece's own
    photos: photos ?? base.photos,
    image: photos ? undefined : base.image,
    added: r.added || undefined,
    edited: (!r.added && own) || undefined,
    hidden: !r.active || !!r.deletedAt,
  };
}

/**
 * What the storefront needs beyond the catalogue file: every added piece and every edited
 * launch piece (full words and photos), and the addresses of deleted pieces.
 */
export async function catalogueChanges(db: DB) {
  const rows = await db
    .select()
    .from(product)
    .where(or(eq(product.added, true), isNotNull(product.blurb), isNotNull(product.deletedAt)))
    .orderBy(desc(product.createdAt));
  return {
    pieces: rows.filter((r) => !r.deletedAt).map((r) => toProduct(r)),
    gone: rows.filter((r) => r.deletedAt).map((r) => r.slug),
  };
}

/** every added piece that is not deleted, newest first */
export async function addedProducts(db: DB): Promise<Product[]> {
  const rows = await db.select().from(product).where(and(eq(product.added, true), isNull(product.deletedAt))).orderBy(desc(product.createdAt));
  return rows.map((r) => toProduct(r));
}

/** any piece by its address, with staff's changes; deleted ones only when asked (old orders) */
export async function findProduct(db: DB, slug: string, opts: { includeDeleted?: boolean } = {}): Promise<Product | null> {
  const [r] = await db.select().from(product).where(eq(product.slug, slug)).limit(1);
  if (!r) return productBySlug(slug) ?? null;
  if (r.deletedAt && !opts.includeDeleted) return null;
  if (!r.added && !productBySlug(slug)) return null; // a launch piece no longer in the catalogue
  return toProduct(r);
}

/** "Essential Hoodie — Black!" → "essential-hoodie-black" */
export function slugify(name: string) {
  return (
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/g, "") || "piece"
  );
}

/**
 * Add a new piece, or change any existing one (launch or added). A piece's address (slug) is
 * made from its name once and never changes, so links and old orders keep working.
 */
export async function saveProduct(db: DB, staffId: string, input: unknown) {
  const d = productInput.parse(input);
  const sizeStock = Object.fromEntries(d.sizes.map((x) => [x.size, x.stock]));
  const stock = d.sizes.reduce((n, x) => n + x.stock, 0);
  const values = {
    name: d.name,
    category: d.category,
    type: d.type,
    pricePaise: d.price * 100,
    sizes: d.sizes.map((x) => x.size),
    sizeStock,
    stock,
    active: d.active,
    colour: d.colour,
    colourFamily: d.colourFamily,
    blurb: d.blurb,
    details: d.details,
    photos: d.photos,
  };

  if (d.slug) {
    const [before] = await db.select().from(product).where(eq(product.slug, d.slug)).limit(1);
    if (!before || before.deletedAt) throw new UserError("That piece no longer exists.");
    // a launch piece keeps its generated photo until new ones are uploaded; an added piece needs one of its own
    if (before.added && !d.photos.length) throw new UserError("Please add at least one photo.", "photos");
    await db.update(product).set(values).where(eq(product.id, before.id));
    await db.insert(auditLog).values({ actorId: staffId, action: "product.edit", entity: "product", entityId: d.slug, data: { name: d.name, price: d.price, sizes: sizeStock, active: d.active, photos: d.photos.length } });
    return { slug: d.slug, created: false };
  }

  if (!d.photos.length) throw new UserError("Please add at least one photo.", "photos");
  // a fresh address: the name, or the name with -2, -3 … if it is taken (by any piece, ever)
  const base = slugify(d.name);
  const taken = new Set((await db.select({ slug: product.slug }).from(product)).map((r) => r.slug));
  let slug = base;
  for (let n = 2; taken.has(slug) || productBySlug(slug); n++) slug = `${base}-${n}`;

  const [last] = await db.select({ sort: product.sort }).from(product).where(ne(product.slug, "")).orderBy(desc(product.sort)).limit(1);
  await db.insert(product).values({ ...values, slug, added: true, sort: (last?.sort ?? 0) + 1 });
  await db.insert(auditLog).values({ actorId: staffId, action: "product.add", entity: "product", entityId: slug, data: { name: d.name, price: d.price, sizes: sizeStock, category: d.category } });
  return { slug, created: true };
}

/** any piece's full record, for the back office's edit form */
export async function productForEditing(db: DB, slug: string) {
  const [r] = await db.select().from(product).where(eq(product.slug, slug)).limit(1);
  if (!r || r.deletedAt) throw new UserError("That piece no longer exists.");
  const p = toProduct(r);
  return {
    ...p,
    active: r.active,
    sizes: p.sizes.map((size) => ({ size, stock: p.sizeStock[size] ?? 0 })),
    photos: r.photos ?? [],
    /** a launch piece's own photos, shown until uploads replace them */
    launchPhotos: (r.photos?.length ? null : (productBySlug(slug)?.photos ?? null)) as Photo[] | null,
    added: r.added,
  };
}

/** Delete a piece: gone from the shop, bags and wishlists, and the product list; old orders keep it. */
export async function deleteProduct(db: DB, staffId: string, slug: string) {
  await db.transaction(async (tx) => {
    const [r] = await tx.select().from(product).where(eq(product.slug, slug)).limit(1).for("update");
    if (!r || r.deletedAt) throw new UserError("That piece is already deleted.");
    await tx.update(product).set({ deletedAt: new Date(), active: false }).where(eq(product.id, r.id));
    await tx.delete(cartItem).where(eq(cartItem.productId, r.id));
    await tx.delete(wishlistItem).where(eq(wishlistItem.productId, r.id));
    await tx.insert(auditLog).values({ actorId: staffId, action: "product.delete", entity: "product", entityId: slug, data: { name: r.name } });
  });
}

/** Bring a deleted piece back, switched on. */
export async function restoreProduct(db: DB, staffId: string, slug: string) {
  const [r] = await db.select().from(product).where(eq(product.slug, slug)).limit(1);
  if (!r?.deletedAt) throw new UserError("That piece is not deleted.");
  await db.update(product).set({ deletedAt: null, active: true }).where(eq(product.id, r.id));
  await db.insert(auditLog).values({ actorId: staffId, action: "product.restore", entity: "product", entityId: slug, data: { name: r.name } });
}
