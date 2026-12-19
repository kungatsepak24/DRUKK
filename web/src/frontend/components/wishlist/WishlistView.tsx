"use client";

import Link from "next/link";
import { useShop } from "@/frontend/state/shop";
import ProductTile from "@/frontend/components/product/ProductTile";
import { useShopPieces } from "@/frontend/state/live";

export default function WishlistView() {
  const wish = useShop((s) => s.wishlist);
  const items = useShopPieces().filter((p) => wish.includes(p.slug));
  return (
    <main className="dr-room dr-room-umber min-h-screen px-4 pb-28 pt-36 md:px-[6vw] md:pt-44" data-tone="dark">
      <div className="text-center">
        <p className="text-[0.62rem] uppercase tracking-[0.45em] text-gold-light">Wishlist</p>
        <h1 className="font-royal mt-5 text-[clamp(2.4rem,5.6vw,5rem)] uppercase italic leading-[0.95] text-ivory">Pieces you are dreaming of</h1>
      </div>
      {items.length === 0 ? (
        <p className="font-serif mt-16 text-center text-2xl italic text-ivory/60">
          Nothing saved yet.{" "}
          <Link href="/collection" className="dr-link not-italic text-gold-light">
            Enter the collection
          </Link>
        </p>
      ) : (
        <div className="mt-16 grid grid-cols-2 gap-x-4 gap-y-16 md:grid-cols-3 md:gap-x-8 xl:grid-cols-4">
          {items.map((p) => (
            <ProductTile key={p.slug} product={p} />
          ))}
        </div>
      )}
    </main>
  );
}
