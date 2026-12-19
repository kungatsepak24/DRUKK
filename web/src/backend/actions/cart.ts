"use server";

import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/database";
import { cartItem, product, wishlistItem } from "@/database/schema";
import type { BagLine } from "@/shared/bag";
import { requireViewer } from "@/backend/auth/session";
import { run } from "@/backend/result";
import { bagInput, wishlistInput } from "@/backend/validation";

/** The bag and wishlist kept on the server, so they follow a signed-in customer to every device. */
export async function getSavedBag() {
  return run(async () => {
    const v = await requireViewer();
    const db = await getDb();
    const [lines, wishes] = await Promise.all([
      db.select({ slug: product.slug, qty: cartItem.qty, options: cartItem.options }).from(cartItem).innerJoin(product, eq(product.id, cartItem.productId)).where(eq(cartItem.userId, v.id)),
      db.select({ slug: product.slug }).from(wishlistItem).innerJoin(product, eq(product.id, wishlistItem.productId)).where(eq(wishlistItem.userId, v.id)),
    ]);
    const bag: BagLine[] = lines.map((l) => ({ slug: l.slug, qty: l.qty, giftWrap: !!l.options.giftWrap, size: l.options.size }));
    return { bag, wishlist: wishes.map((w) => w.slug) };
  });
}

async function productIds(slugs: string[]) {
  const db = await getDb();
  if (!slugs.length) return new Map<string, string>();
  const rows = await db.select({ id: product.id, slug: product.slug }).from(product).where(inArray(product.slug, slugs));
  return new Map(rows.map((r) => [r.slug, r.id]));
}

/** Replace the saved bag with the one in the browser (already merged by the client). */
export async function saveBag(input: unknown) {
  return run(async () => {
    const v = await requireViewer();
    const lines = bagInput.parse(input);
    const ids = await productIds(lines.map((l) => l.slug));
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx.delete(cartItem).where(eq(cartItem.userId, v.id));
      const rows = lines
        .filter((l) => ids.has(l.slug))
        .map((l) => ({ userId: v.id, productId: ids.get(l.slug)!, qty: l.qty, options: { size: l.size, giftWrap: l.giftWrap }, optionsKey: l.size ?? "" }));
      if (rows.length) await tx.insert(cartItem).values(rows).onConflictDoNothing();
    });
    return true;
  });
}

export async function saveWishlist(input: unknown) {
  return run(async () => {
    const v = await requireViewer();
    const slugs = wishlistInput.parse(input);
    const ids = await productIds(slugs);
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx.delete(wishlistItem).where(eq(wishlistItem.userId, v.id));
      const rows = slugs.filter((s) => ids.has(s)).map((s) => ({ userId: v.id, productId: ids.get(s)! }));
      if (rows.length) await tx.insert(wishlistItem).values(rows).onConflictDoNothing();
    });
    return true;
  });
}
