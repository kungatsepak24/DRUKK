"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useExperience } from "@/frontend/state/experience";
import { useT } from "@/frontend/i18n";

/**
 * Shot 1 — the brand still: the gold DRUK and endless knot, the frame the intro film ends on.
 * No motion of its own, so the film flows straight into it. The words sit centred below.
 */
const STILL = {
  wide: "/media/druk/intro-desktop-end.webp?v=5",
  tall: "/media/druk/intro-mobile-end.webp?v=5",
};

export default function RoyalFilm() {
  const t = useT();
  const openingDone = useExperience((s) => s.openingDone);
  const root = useRef<HTMLElement>(null);

  // the words rise once the silk has lifted away
  useEffect(() => {
    if (!openingDone || !root.current) return;
    const ctx = gsap.context(() => {
      // entrance: under a second, a strong ease-out, a short stagger — the image has already settled
      gsap.fromTo(".rf-fade", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.9, ease: "expo.out", stagger: { each: 0.08, from: "start" }, delay: 0.1 });
      gsap.fromTo(".rf-line", { y: 0, yPercent: 115 }, { y: 0, yPercent: 0, duration: 1.0, ease: "expo.out", stagger: 0.08, delay: 0.15 });
    }, root);
    return () => ctx.revert();
  }, [openingDone]);

  return (
    <section ref={root} id="top" className="dr-grain relative h-[100svh] min-h-[560px] overflow-hidden bg-noir" data-tone="dark" aria-label="DRUK 01">
      {/* the gold mark, drawn back and up to crown the words (globals.css .dr-brand-fit) — the intro's last frame glides into exactly this place */}
      <div className="dr-brand dr-brand-fit absolute inset-0" aria-hidden>
        <picture>
          <source media="(max-aspect-ratio: 4/5)" srcSet={STILL.tall} />
          <img src={STILL.wide} alt="" className="absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
        </picture>
      </div>

      {/* veils: the header reads at the top, the words at the bottom; the gold mark stays clear */}
      <div
        className="pointer-events-none absolute inset-0 z-[4]"
        style={{ background: "linear-gradient(180deg, rgba(11,10,8,0.55) 0%, rgba(11,10,8,0) 18%, rgba(11,10,8,0) 54%, rgba(11,10,8,0.85) 76%, #0b0a08 100%)" }}
      />

      <div className="absolute inset-x-0 bottom-0 z-[5] px-6 pb-[max(3.5rem,8svh)] text-center md:px-10">
        <p className="rf-fade text-[0.62rem] uppercase tracking-[0.42em] text-gold-light/90 opacity-0 md:text-[0.68rem]">{t("hero.eyebrow")}</p>
        <h1 className="font-royal mt-3 text-[clamp(1.6rem,3.4vw,3rem)] font-normal uppercase leading-[1.02] tracking-[0.01em] text-ivory">
          <span className="block overflow-hidden pb-[0.06em]">
            <span className="rf-line block" style={{ transform: "translateY(115%)" }}>
              {t("hero.title1")}
            </span>
          </span>
          <span className="block overflow-hidden pb-[0.06em]">
            <span className="rf-line block" style={{ transform: "translateY(115%)" }}>
              {t("hero.title2")}
            </span>
          </span>
        </h1>
        <div className="rf-fade mt-7 flex justify-center opacity-0">
          <Link href="/collection" className="dr-oval text-ivory hover:bg-ivory hover:text-noir" data-cursor>
            {t("hero.cta")}
          </Link>
        </div>
      </div>
    </section>
  );
}
