"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { lineKey, type BagLine } from "@/shared/bag";

/**
 * The bag and wishlist in the browser. For a signed-in customer they are mirrored to the
 * server (see components/account/CartSync), so the same bag follows them to every device.
 */

export type { BagLine };
export { lineKey };

export { SHIPPING, GIFT_WRAP_PRICE } from "@/shared/pricing";

type ShopState = {
  bag: BagLine[];
  wishlist: string[];
  bagOpen: boolean;
  addToBag: (line: Omit<BagLine, "qty">) => void;
  /** by line key (piece + size, see shared/bag.ts) */
  removeFromBag: (key: string) => void;
  setQty: (key: string, qty: number) => void;
  toggleWish: (slug: string) => void;
  setBagOpen: (open: boolean) => void;
  /** replace both at once (after merging with the server, or on sign-out) */
  replaceAll: (bag: BagLine[], wishlist: string[]) => void;
};

export const useShop = create<ShopState>()(
  persist(
    (set) => ({
      bag: [],
      wishlist: [],
      bagOpen: false,
      addToBag: (line) =>
        set((s) => {
          const k = lineKey(line);
          const existing = s.bag.find((b) => lineKey(b) === k);
          if (existing) return { bag: s.bag.map((b) => (lineKey(b) === k ? { ...b, ...line, qty: Math.min(10, b.qty + 1) } : b)), bagOpen: true };
          return { bag: [...s.bag, { ...line, qty: 1 }], bagOpen: true };
        }),
      removeFromBag: (key) => set((s) => ({ bag: s.bag.filter((b) => lineKey(b) !== key) })),
      setQty: (key, qty) => set((s) => ({ bag: s.bag.map((b) => (lineKey(b) === key ? { ...b, qty: Math.min(10, Math.max(1, qty)) } : b)) })),
      toggleWish: (slug) =>
        set((s) => ({ wishlist: s.wishlist.includes(slug) ? s.wishlist.filter((x) => x !== slug) : [...s.wishlist, slug] })),
      setBagOpen: (bagOpen) => set({ bagOpen }),
      replaceAll: (bag, wishlist) => set({ bag, wishlist }),
    }),
    { name: "dr-shop", skipHydration: true, partialize: (s) => ({ bag: s.bag, wishlist: s.wishlist }) },
  ),
);
