"use client";

import { useEffect, useRef } from "react";
import { create } from "zustand";
import gsap from "gsap";
import { useRouter } from "next/navigation";
import { Wordmark } from "@/frontend/components/brand/Logo";

type CurtainState = {
  phase: "idle" | "closing" | "closed" | "opening";
  color: string;
  href: string | null;
  go: (href: string, color?: string) => void;
  release: () => void;
  _set: (p: Partial<CurtainState>) => void;
};

export const useCurtain = create<CurtainState>((set, get) => ({
  phase: "idle",
  color: "#0b0b0a",
  href: null,
  go: (href, color) => {
    if (get().phase !== "idle") return;
    set({ phase: "closing", href, color: color ?? "#0b0b0a" });
  },
  release: () => {
    if (get().phase === "closed") set({ phase: "opening" });
  },
  _set: (p) => set(p),
}));

/** A curtain with the red thunder dragon and a gold hem that drops between pages and lifts on arrival. */
export default function Curtain() {
  const el = useRef<HTMLDivElement>(null);
  const { phase, color, href, _set } = useCurtain();
  const router = useRouter();

  useEffect(() => {
    const c = el.current;
    if (!c) return;
    if (phase === "closing") {
      gsap.set(c, { visibility: "visible", yPercent: -100 });
      gsap.fromTo(c.querySelector(".curtain-mark"), { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.6, delay: 0.35 });
      gsap.to(c, {
        yPercent: 0,
        duration: 0.85,
        ease: "expo.inOut",
        onComplete: () => {
          _set({ phase: "closed" });
          if (href) router.push(href);
          // safety: never leave the curtain down
          setTimeout(() => useCurtain.getState().release(), 2500);
        },
      });
    }
    if (phase === "opening") {
      gsap.to(c, {
        yPercent: -100,
        duration: 1.1,
        ease: "expo.inOut",
        delay: 0.15,
        onComplete: () => {
          gsap.set(c, { visibility: "hidden" });
          _set({ phase: "idle", href: null });
        },
      });
    }
  }, [phase, href, router, _set]);

  return (
    <div ref={el} className="invisible fixed inset-0 z-[90] flex items-center justify-center text-gold-light" style={{ background: color }} aria-hidden>
      {/* the red thunder dragon behind the mark, dimmed so the wordmark reads; loaded up front so it is ready when the curtain drops */}
      <picture>
        <source media="(max-aspect-ratio: 4/5)" srcSet="/media/druk/curtain/dragon-tall.webp?v=1" />
        <img src="/media/druk/curtain/dragon-wide.webp?v=1" alt="" className="absolute inset-0 h-full w-full object-cover" loading="eager" decoding="async" />
      </picture>
      <div className="absolute inset-0 bg-[#0b0b0a]/45" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_48%_32%_at_50%_50%,rgba(11,11,10,0.8),transparent_100%)]" />
      <div className="curtain-mark relative">
        <Wordmark size="lg" foil />
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-gold-deep via-gold-light to-gold-deep" />
      <div className="absolute inset-x-0 bottom-[7px] h-px bg-gold/50" />
    </div>
  );
}
