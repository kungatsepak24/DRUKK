"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Media from "@/frontend/components/media/Media";
import type { AssetId } from "@/shared/assets";
import { ROOM, kindLine, type CategoryId } from "@/shared/catalog";
import { useShopPieces } from "@/frontend/state/live";
import { useCurtain } from "@/frontend/components/chrome/Curtain";
import PieceImage from "@/frontend/components/product/PieceImage";

gsap.registerPlugin(ScrollTrigger);

/**
 * Shots 3 + 4 — an edit of six pieces beside a short film, each on its collection's black:
 * Winter, then Summer mirrored. No prices here: this is the showroom, not the till.
 */
const EYEBROW: Record<CategoryId, string> = {
  winter: "Hoodies · Fleece · Knits · Jackets",
  summer: "Tees · Shirts · Light trousers",
};
export default function Edit({
  category,
  title,
  film,
  filmTitle,
  mirrored = false,
}: {
  category: CategoryId;
  title: string;
  film: AssetId;
  filmTitle: string;
  mirrored?: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  const go = useCurtain((s) => s.go);
  // the curated pieces of this house, with any edits from the back office (deleted ones left out)
  const pieces = useShopPieces();
  const items = pieces.filter((p) => p.category === category && p.featured).slice(0, 6);
  const href = `/collection?category=${category}`;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      gsap.from(".ed-head > *", { y: 30, opacity: 0, duration: 1.2, ease: "expo.out", stagger: 0.1, scrollTrigger: { trigger: el, start: "top 75%" } });
      gsap.from(".ed-tile", {
        y: 60,
        opacity: 0,
        duration: 1.3,
        ease: "expo.out",
        stagger: { each: 0.07, from: mirrored ? "end" : "start" },
        scrollTrigger: { trigger: ".ed-grid", start: "top 80%" },
      });
      gsap.fromTo(".ed-film-inner", { scale: 1.15 }, { scale: 1, ease: "none", scrollTrigger: { trigger: ".ed-grid", start: "top bottom", end: "bottom top", scrub: true } });
    }, el);
    return () => ctx.revert();
  }, [mirrored]);

  return (
    <section ref={root} className={`dr-room dr-room-${ROOM[category]} relative px-4 py-24 md:px-[6vw] md:py-32`} data-tone="dark" id={`edit-${category}`}>
      <header className="ed-head mb-12 flex flex-col items-center text-center md:mb-16">
        <p className="text-[0.6rem] uppercase tracking-[0.45em] text-gold-light/90">{EYEBROW[category]}</p>
        <div className="mt-5 flex items-center gap-5">
          <span className="hidden h-px w-16 bg-gold/50 md:block" />
          <h2 className="font-royal text-[clamp(2rem,4vw,3.8rem)] uppercase italic leading-none text-ivory">{title}</h2>
          <span className="hidden h-px w-16 bg-gold/50 md:block" />
        </div>
        <Link href={href} className="dr-link mt-6 text-[0.72rem] uppercase tracking-[0.3em] text-gold-light">
          Discover
        </Link>
      </header>

      <div
        className={`ed-grid grid grid-cols-2 gap-2.5 md:grid-flow-dense md:gap-4 md:grid-rows-2 ${
          mirrored ? "md:grid-cols-[1fr_1fr_1fr_1.5fr]" : "md:grid-cols-[1.5fr_1fr_1fr_1fr]"
        }`}
      >
        {/* the film tile */}
        <Link
          href={href}
          className={`ed-tile group relative col-span-2 aspect-[4/5] overflow-hidden bg-noir text-ivory md:col-span-1 md:row-span-2 md:aspect-auto ${
            mirrored ? "md:col-start-4 md:row-start-1" : "md:col-start-1 md:row-start-1"
          }`}
          data-cursor
        >
          <div className="ed-film-inner absolute inset-0">
            <Media id={film} className="absolute inset-0" align="top-left" />
          </div>
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgba(11,9,7,0.7))]" />
          <div className="absolute bottom-8 left-7 right-7 md:bottom-8 md:left-7 lg:bottom-10 lg:left-10">
            <p className="font-serif text-[clamp(1.7rem,3vw,3.1rem)] font-light leading-[1.02]">{filmTitle}</p>
            <span className="dr-link mt-4 inline-block text-[0.78rem] tracking-[0.12em]">View More</span>
          </div>
        </Link>

        {items.map((p) => (
          <button key={p.slug} onClick={() => go(`/product/${p.slug}`)} className="ed-tile group flex flex-col text-left" aria-label={p.name} data-cursor>
            <span className="relative block aspect-[4/5] w-full overflow-hidden bg-[#e7e3dc] outline outline-1 outline-offset-[4px] outline-gold/0 transition-[outline-color] duration-700 group-hover:outline-gold/45">
              <span className="absolute inset-0 block transition-transform duration-[1.4s] ease-[var(--ease-silk)] group-hover:scale-[1.06]">
                <PieceImage p={p} className="absolute inset-0" />
              </span>
              {/* on a screen with a pointer the name appears on the plain wall above the piece */}
              <span className="pointer-events-none absolute inset-x-0 top-0 hidden -translate-y-2 px-5 pt-5 opacity-0 transition-all duration-700 ease-[var(--ease-silk)] group-hover:translate-y-0 group-hover:opacity-100 md:block">
                <span className="font-serif block text-lg leading-tight text-ink lg:text-xl">{p.name}</span>
                <span className="mt-1 block text-[0.6rem] uppercase tracking-[0.26em] text-ink/55">{kindLine(p)}</span>
              </span>
            </span>
            {/* on a phone it is written beneath, like a label */}
            <span className="px-1 pb-3 pt-2.5 md:hidden">
              <span className="font-serif block text-[1.02rem] leading-tight text-ivory">{p.name}</span>
              <span className="mt-1 block text-[0.6rem] uppercase tracking-[0.24em] text-ivory/55">{kindLine(p)}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
