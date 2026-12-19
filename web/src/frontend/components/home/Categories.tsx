"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import Media from "@/frontend/components/media/Media";
import { assetFile, type AssetId } from "@/shared/assets";
import { CATEGORIES } from "@/shared/catalog";

/**
 * Shot 5 — the collections: Winter · Summer.
 * One film fills the screen behind a tall column for each. Point at a column and its own
 * film slides in through narrow bands, like light through a palace screen — and it travels
 * the way the hand does: come in from the right and it sweeps right to left, come in from
 * the left and it sweeps left to right (from above or below, it falls or rises).
 */
const LAYERS: { id: AssetId; tint: string }[] = [
  { id: "K0", tint: "linear-gradient(160deg,#211a12,#0e0b08)" },
  { id: "K1", tint: "linear-gradient(160deg,#4a0f1a,#1a0509)" },
  { id: "K2", tint: "linear-gradient(160deg,#25344c,#0d1420)" },
];
const STRIPS = 9;
const BANDS = 6;

/** which way the incoming film travels across the screen */
type Dir = "right" | "left" | "down" | "up";
type Edge = "left" | "right" | "top" | "bottom";
/** came in by the left edge → the hand is moving right, so the film sweeps right */
const INTO: Record<Edge, Dir> = { left: "right", right: "left", top: "down", bottom: "up" };
/** left by the right edge → the hand is moving right */
const OUT: Record<Edge, Dir> = { left: "left", right: "right", top: "up", bottom: "down" };

/** the edge of `el` nearest the pointer — the side it just crossed */
function edgeOf(el: Element, x: number, y: number): Edge {
  const r = el.getBoundingClientRect();
  const d: Record<Edge, number> = { left: x - r.left, right: r.right - x, top: y - r.top, bottom: r.bottom - y };
  return (Object.keys(d) as Edge[]).reduce((a, b) => (d[a] <= d[b] ? a : b));
}

/** vertical bands for a sideways sweep, horizontal bands for a fall or a rise */
function maskFor(el: HTMLElement, dir: Dir) {
  const across = dir === "right" || dir === "left";
  const angle = { right: 90, left: 270, down: 180, up: 0 }[dir];
  const g = `linear-gradient(${angle}deg, #000 calc(var(--p) * 1%), transparent calc(var(--p) * 1%))`;
  const size = across ? `calc(100% / ${STRIPS}) 100%` : `100% calc(100% / ${BANDS})`;
  const repeat = across ? "repeat-x" : "repeat-y";
  for (const pre of ["", "-webkit-"]) {
    el.style.setProperty(`${pre}mask-image`, g);
    el.style.setProperty(`${pre}mask-size`, size);
    el.style.setProperty(`${pre}mask-repeat`, repeat);
  }
}

export default function Categories() {
  const [on, setOn] = useState(0); // 0 = the resting film, 1–3 = a category
  const layers = useRef<(HTMLDivElement | null)[]>([]);
  const vids = useRef<(HTMLVideoElement | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const front = useRef(0);
  const visible = useRef(false);
  const dir = useRef<Dir>("right");

  // only the film in front plays (and, during a wipe, the one it covers) — never four at once
  const play = (k: number, keep = -1) =>
    vids.current.forEach((v, j) => {
      if (!v) return;
      if (j === k && visible.current) v.play().catch(() => {});
      else if (j !== keep) v.pause();
    });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        visible.current = e.isIntersecting;
        play(front.current);
      },
      { threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = layers.current[on];
    if (!el || front.current === on) return;
    const below = front.current;
    front.current = on;
    layers.current.forEach((l, k) => l && (l.style.zIndex = k === on ? "3" : k === below ? "2" : "1"));
    play(on, below);
    maskFor(el, dir.current);
    const tw = gsap.fromTo(el, { "--p": 0 }, { "--p": 100, duration: 1.15, ease: "expo.inOut", onComplete: () => vids.current[below]?.pause() });
    return () => {
      tw.progress(1);
    };
  }, [on]);

  const mask = (k: number): React.CSSProperties => {
    const g = `linear-gradient(90deg, #000 calc(var(--p) * 1%), transparent calc(var(--p) * 1%))`;
    return {
      zIndex: k === 0 ? 3 : 1,
      ["--p" as string]: k === 0 ? 100 : 0,
      WebkitMaskImage: g,
      maskImage: g,
      WebkitMaskSize: `calc(100% / ${STRIPS}) 100%`,
      maskSize: `calc(100% / ${STRIPS}) 100%`,
      WebkitMaskRepeat: "repeat-x",
      maskRepeat: "repeat-x",
    };
  };

  return (
    <section id="categories" className="relative bg-noir text-ivory" data-tone="dark">
      {/* desktop: one screen, three columns */}
      <div ref={box} className="relative hidden h-[100svh] min-h-[640px] overflow-hidden md:block" onPointerLeave={(e) => {
          dir.current = OUT[edgeOf(e.currentTarget, e.clientX, e.clientY)];
          setOn(0);
        }}
      >
        {LAYERS.map((l, k) => {
          const f = assetFile(l.id);
          return (
            <div
              key={l.id}
              ref={(el) => {
                layers.current[k] = el;
              }}
              className="absolute inset-0"
              style={mask(k)}
            >
              {f?.kind === "video" ? (
                <video
                  ref={(el) => {
                    vids.current[k] = el;
                  }}
                  src={f.src}
                  poster={f.poster}
                  className="h-full w-full object-cover"
                  muted
                  loop
                  playsInline
                  preload={k === 0 ? "auto" : "metadata"}
                  aria-hidden
                />
              ) : (
                <Media id={l.id} className="absolute inset-0" tint={l.tint} align="bottom-left" />
              )}
            </div>
          );
        })}
        {/* a veil deep enough for ivory lettering over the palest film (the checked cotton) */}
        <div className="pointer-events-none absolute inset-0 z-[4] bg-[linear-gradient(180deg,rgba(11,9,7,0.62),rgba(11,9,7,0.34)_38%,rgba(11,9,7,0.4)_62%,rgba(11,9,7,0.7))]" />
        <div className="pointer-events-none absolute inset-0 z-[4] bg-[radial-gradient(ellipse_60%_38%_at_50%_50%,rgba(11,9,7,0.28),transparent)]" />

        <div className="relative z-[5] grid h-full grid-cols-2">
          {CATEGORIES.map((c, k) => {
            const active = on === k + 1;
            return (
              <div
                key={c.id}
                onPointerEnter={(e) => {
                  dir.current = INTO[edgeOf(e.currentTarget, e.clientX, e.clientY)];
                  setOn(k + 1);
                }}
                className={`group relative flex flex-col items-center justify-center px-8 text-center [text-shadow:0_2px_28px_rgba(0,0,0,0.5)] ${k > 0 ? "border-l border-ivory/20" : ""}`}
              >
                <h3 className={`font-royal text-[clamp(2rem,4.2vw,4.6rem)] uppercase leading-none tracking-[0.04em] transition-colors duration-700 ${active ? "text-gold-light" : "text-ivory"}`}>
                  {c.name.split(" ")[0]}
                  {c.name.includes(" ") && <span className="block text-[0.42em] tracking-[0.3em]">{c.name.split(" ").slice(1).join(" ")}</span>}
                </h3>
                <p className={`mt-4 text-[0.66rem] uppercase tracking-[0.4em] transition-colors duration-700 ${active ? "text-gold-light" : "text-ivory/80"}`}>Collection</p>

                <div className="relative mt-10 grid h-40 w-full max-w-sm place-items-start justify-items-center">
                  <span
                    className={`col-start-1 row-start-1 grid h-16 w-16 place-items-center rounded-md border border-ivory/40 text-2xl font-light transition-all duration-700 ease-[var(--ease-silk)] ${active ? "scale-75 opacity-0" : "opacity-100"}`}
                    aria-hidden
                  >
                    +
                  </span>
                  <div className={`col-start-1 row-start-1 transition-all duration-700 ease-[var(--ease-silk)] ${active ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"}`}>
                    <p className="font-serif text-[1.45rem] leading-snug text-ivory">{c.line}</p>
                    <Link href={`/collection?category=${c.id}`} className="dr-link mt-6 inline-block text-[0.7rem] uppercase tracking-[0.3em] text-ivory" data-cursor>
                      View category ↗
                    </Link>
                  </div>
                </div>
                <Link href={`/collection?category=${c.id}`} className="absolute inset-0 z-[-1]" aria-label={`${c.name} collection`} tabIndex={-1} />
              </div>
            );
          })}
        </div>
      </div>

      {/* phones: a tall panel for each collection, with its own film */}
      <div className="md:hidden">
        {CATEGORIES.map((c, k) => (
          <Link key={c.id} href={`/collection?category=${c.id}`} className="relative block h-[78svh] overflow-hidden border-b border-ivory/10">
            <Media id={c.film} className="absolute inset-0" tint={LAYERS[k + 1].tint} align="top-left" />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,9,7,0.3),rgba(11,9,7,0.45)_45%,rgba(11,9,7,0.82))]" />
            <div className="absolute inset-x-6 bottom-12 text-center">
              <h3 className="font-royal text-5xl uppercase leading-none">
                {c.name.split(" ")[0]}
                {c.name.includes(" ") && <span className="mt-1 block text-[0.42em] tracking-[0.3em]">{c.name.split(" ").slice(1).join(" ")}</span>}
              </h3>
              <p className="mt-3 text-[0.62rem] uppercase tracking-[0.4em] text-gold-light">Collection</p>
              <p className="font-serif mx-auto mt-5 max-w-xs text-xl leading-snug text-ivory/85">{c.line}</p>
              <span className="dr-link mt-5 inline-block text-[0.66rem] uppercase tracking-[0.3em]">View category ↗</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
