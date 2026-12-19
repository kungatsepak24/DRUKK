import { PRODUCTS } from "@/shared/catalog";
import type { DB } from "./index";
import { product } from "./schema";

/**
 * Every launch piece gets a row: price in paise, opening stock in every size, its collection and
 * type. Pieces held back for review (the endless knot, AI-made lettering) start switched off.
 * Existing rows are never overwritten — once staff change a price, stock or on-sale in the back
 * office, that is the truth. New pieces added to the catalogue appear automatically.
 */
export async function seedCatalogue(db: DB) {
  await db
    .insert(product)
    .values(
      PRODUCTS.map((p, i) => ({
        slug: p.slug,
        name: p.name,
        category: p.category,
        type: p.type,
        pricePaise: p.price * 100,
        sizes: p.sizes,
        sizeStock: p.sizeStock,
        stock: p.stock,
        active: !p.review,
        sort: i,
      })),
    )
    .onConflictDoNothing({ target: product.slug });
}
