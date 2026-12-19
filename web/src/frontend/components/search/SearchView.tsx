"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import ProductTile from "@/frontend/components/product/ProductTile";
import { useShopPieces } from "@/frontend/state/live";
import { useCurtain } from "@/frontend/components/chrome/Curtain";
import { searchPieces } from "@/shared/search";

const SUGGESTIONS = ["Hoodie", "Dragon", "Puffer", "Black tee", "Knit", "Cargo"];

/** Search the shop: the words live in the address (?q=…), so a search can be shared or bookmarked. */
export default function SearchView() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const release = useCurtain((s) => s.release);
  const [q, setQ] = useState(params.get("q") ?? "");
  const input = useRef<HTMLInputElement>(null);
  const pieces = useShopPieces();
  const found = useMemo(() => searchPieces(pieces, q), [pieces, q]);

  useEffect(() => {
    release();
    input.current?.focus();
  }, [release]);

  // keep the address in step with what is typed, without adding a history entry per letter
  useEffect(() => {
    const id = window.setTimeout(() => router.replace(q.trim() ? `${path}?q=${encodeURIComponent(q.trim())}` : path, { scroll: false }), 250);
    return () => clearTimeout(id);
  }, [q, path, router]);

  return (
    <main className="dr-room dr-room-umber min-h-screen px-4 pb-28 pt-28 md:px-[6vw] md:pt-36" data-tone="dark">
      <form role="search" onSubmit={(e) => e.preventDefault()} className="mx-auto max-w-3xl">
        <label htmlFor="search" className="text-[0.62rem] uppercase tracking-[0.4em] text-ivory/50">
          Search DRUK
        </label>
        <input
          id="search"
          ref={input}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value.slice(0, 60))}
          placeholder="Hoodie, dragon, black tee…"
          autoComplete="off"
          className="font-royal mt-4 w-full border-b border-ivory/25 bg-transparent pb-4 text-[clamp(1.6rem,4vw,3rem)] uppercase text-ivory outline-none placeholder:text-ivory/20 focus:border-ivory"
        />
        <div className="mt-5 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" onClick={() => setQ(s)} className="border border-ivory/20 px-3 py-1.5 text-[0.72rem] text-ivory/70 transition hover:border-ivory hover:text-ivory">
              {s}
            </button>
          ))}
        </div>
      </form>

      <p className="mx-auto mt-14 max-w-3xl text-[0.62rem] uppercase tracking-[0.32em] text-ivory/50" aria-live="polite">
        {q.trim() ? `${found.length} ${found.length === 1 ? "piece" : "pieces"} for “${q.trim()}”` : "Type to search every piece"}
      </p>

      {q.trim() && found.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-2xl text-ivory/60">Nothing matches that yet.</p>
          <Link href="/collection" className="dr-link mt-6 inline-block text-[0.66rem] uppercase tracking-[0.35em] text-gold-light">
            See every piece
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-14 md:grid-cols-3 md:gap-x-8 xl:grid-cols-4">
          {found.map((p) => (
            <ProductTile key={p.slug} product={p} />
          ))}
        </div>
      )}
    </main>
  );
}
