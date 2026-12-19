"use client";

import { useEffect, useRef } from "react";
import { useSession } from "@/frontend/auth-client";
import { useShop, type BagLine } from "@/frontend/state/shop";
import { getSavedBag, saveBag, saveWishlist } from "@/backend/actions/cart";

/**
 * Keeps the bag and wishlist in this browser and on the server in step:
 *  - on sign-in, the two are merged (nothing they chose on either device is lost);
 *  - afterwards each change is saved within a second;
 *  - on sign-out the bag and wishlist leave this device with them.
 */
function merge(local: BagLine[], saved: BagLine[]) {
  const out = new Map<string, BagLine>();
  for (const l of saved) out.set(l.slug, l);
  for (const l of local) {
    const s = out.get(l.slug);
    out.set(l.slug, s ? { ...l, qty: Math.max(l.qty, s.qty) } : l);
  }
  return [...out.values()].slice(0, 30);
}

export default function CartSync() {
  const { data, isPending } = useSession();
  const userId = data?.user?.id ?? null;
  const synced = useRef<string | null>(null);
  const lastUser = useRef<string | null>(null);

  // sign-in: merge, then keep saving
  useEffect(() => {
    if (isPending) return;
    if (!userId) {
      // they have just signed out on this device
      if (lastUser.current) useShop.getState().replaceAll([], []);
      lastUser.current = null;
      synced.current = null;
      return;
    }
    lastUser.current = userId;
    if (synced.current === userId) return;
    let cancelled = false;
    let unsub: (() => void) | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const start = async () => {
      if (!useShop.persist.hasHydrated()) await new Promise<void>((r) => useShop.persist.onFinishHydration(() => r()));
      const res = await getSavedBag();
      if (cancelled || !res.ok) return;
      const s = useShop.getState();
      const bag = merge(s.bag, res.data.bag);
      const wishlist = [...new Set([...res.data.wishlist, ...s.wishlist])].slice(0, 100);
      s.replaceAll(bag, wishlist);
      await Promise.all([saveBag(bag), saveWishlist(wishlist)]);
      synced.current = userId;

      let prev = { bag, wishlist };
      unsub = useShop.subscribe((st) => {
        if (st.bag === prev.bag && st.wishlist === prev.wishlist) return;
        const bagChanged = st.bag !== prev.bag;
        const wishChanged = st.wishlist !== prev.wishlist;
        prev = { bag: st.bag, wishlist: st.wishlist };
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (bagChanged) saveBag(st.bag);
          if (wishChanged) saveWishlist(st.wishlist);
        }, 700);
      });
    };
    start();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      unsub?.();
    };
  }, [userId, isPending]);

  return null;
}
