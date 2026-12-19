import { connection } from "next/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/database";
import { product } from "@/database/schema";
import { catalogueChanges } from "@/backend/services/products";

/**
 * The shop's live catalogue: today's price, stock per size and on-sale for every piece, as the back
 * office set them; the pieces added there and the launch pieces edited there (words and
 * photos); and the addresses of deleted pieces. The storefront pages are static
 * (fast) and read this once a visit (src/frontend/state/live.ts).
 */
export async function GET() {
  await connection();
  const db = await getDb();
  const [rows, changes] = await Promise.all([
    db.select({ slug: product.slug, pricePaise: product.pricePaise, stock: product.stock, sizeStock: product.sizeStock, active: product.active }).from(product).orderBy(asc(product.sort)),
    catalogueChanges(db),
  ]);
  return Response.json(
    { live: Object.fromEntries(rows.map((r) => [r.slug, { price: r.pricePaise / 100, stock: r.stock, sizes: r.sizeStock, active: r.active }])), ...changes },
    { headers: { "cache-control": "private, max-age=30" } },
  );
}
