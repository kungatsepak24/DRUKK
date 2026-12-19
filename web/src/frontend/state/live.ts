"use client";

import { useEffect, useMemo } from "react";
import { create } from "zustand";
import { PRODUCTS, type Product } from "@/shared/catalog";

/**
 * The shop's live catalogue, from /api/catalog — fetched once per visit and refreshed when the
 * tab comes back after a while:
 *   - today's price, stock and "on sale" for every piece, as the back office set them;
 *   - the pieces added in the back office, and launch pieces edited there (words and photos);
 *   - the addresses of deleted pieces, which the shop then leaves out.
 * Until it arrives the storefront shows the launch catalogue's own figures, which start
 * identical — so nothing jumps.
 */
type Live = Record<string, { price: number; stock: number; sizes: Record<string, number>; active: boolean }>;
type Catalogue = { live: Live | null; pieces: Product[]; gone: string[]; at: number; load: (force?: boolean) => void };

const useStore = create<Catalogue>((set, get) => ({
  live: null,
  pieces: [],
  gone: [],
  at: 0,
  load: (force = false) => {
    if (!force && Date.now() - get().at < 60_000) return;
    set({ at: Date.now() });
    fetch("/api/catalog", force ? { cache: "no-store" } : undefined)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { live: Live; pieces: Product[]; gone: string[] } | null) => d && set({ live: d.live, pieces: d.pieces, gone: d.gone }))
      .catch(() => set({ at: 0 }));
  },
}));

/** fetch the newest catalogue now (the back office calls this after saving a piece) */
export const refreshCatalogue = () => useStore.getState().load(true);

export function useLiveCatalogue() {
  const load = useStore((s) => s.load);
  useEffect(() => {
    load();
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [load]);
  return useStore((s) => s.live);
}

/**
 * every piece there is — added ones first (newest first), then the launch pieces with any
 * edits from the back office — including switched-off ones (for bags), never deleted ones
 */
export function useCatalogue(): Product[] {
  useLiveCatalogue();
  const pieces = useStore((s) => s.pieces);
  const gone = useStore((s) => s.gone);
  return useMemo(() => {
    const changed = new Map(pieces.map((p) => [p.slug, p]));
    const out = new Set(gone);
    const launch = PRODUCTS.filter((p) => !out.has(p.slug)).map((p) => changed.get(p.slug) ?? p);
    return [...pieces.filter((p) => p.added), ...launch];
  }, [pieces, gone]);
}

/** the pieces a customer may browse: everything except added pieces that are switched off */
export function useShopPieces(): Product[] {
  const all = useCatalogue();
  return useMemo(() => all.filter((p) => !p.hidden), [all]);
}

/** a lookup by address, for lists of slugs (bag, wishlist, orders) */
export function useProductLookup() {
  const all = useCatalogue();
  return useMemo(() => {
    const map = new Map(all.map((p) => [p.slug, p]));
    return (slug: string) => map.get(slug);
  }, [all]);
}

/** price (₹), stock (in all and per size) and availability of one piece */
export function useLivePiece(slug: string) {
  const live = useLiveCatalogue();
  const find = useProductLookup();
  const p = find(slug);
  const l = live?.[slug];
  return {
    price: l?.price ?? p?.price ?? 0,
    stock: l?.stock ?? p?.stock ?? 0,
    sizeStock: l?.sizes ?? p?.sizeStock ?? {},
    active: l?.active ?? !p?.hidden,
    known: !!l,
  };
}
