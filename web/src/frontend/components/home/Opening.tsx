"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { OPENING_KEY, useExperience } from "@/frontend/state/experience";
import { useT } from "@/frontend/i18n";

/**
 * Shot 0 — the opening, once per visit: the thunder-dragon film (a 9:16 cut on tall screens),
 * ending on the gold DRUK. That last frame then glides back and up into the hero's place (the
 * same .dr-brand-fit the hero uses), and only once the two match does the door fade, so the film
 * and the site read as one shot. Skip, a scroll or a key press crossfades straight in; a slow
 * connection never holds the visitor at the door. Arriving on
 * any other page, or with reduced motion, skips it (shared/opening.ts, set before paint).
 */

const FILM = {
  wide: { src: "/media/druk/intro-desktop.mp4?v=5", poster: "/media/druk/intro-desktop-start.webp?v=5" },
  tall: { src: "/media/druk/intro-mobile.mp4?v=5", poster: "/media/druk/intro-mobile-start.webp?v=5" },
} as const;
const TALL = "(max-aspect-ratio: 4/5)";
/** the longest the door is held if the film is slow to come */
const GIVE_UP_MS = 11000;

const skipped = () => document.documentElement.classList.contains("dr-skip-opening");
const noChange = () => () => {};
const useTall = () => useSyncExternalStore(noChange, () => matchMedia(TALL).matches, () => null);

export default function Opening() {
  const t = useT();
  const setOpeningDone = useExperience((s) => s.setOpeningDone);
  const setUnveiling = useExperience((s) => s.setUnveiling);
  const tall = useTall();
  const [gone, setGone] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [settling, setSettling] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const done = useRef(false);

  // let the visitor in: remember it for this visit, reveal the site beneath, fade the door
  const finish = useCallback(
    (fade = 700) => {
      if (done.current) return;
      done.current = true;
      try {
        sessionStorage.setItem(OPENING_KEY, "1");
      } catch {}
      document.documentElement.classList.remove("dr-locked");
      window.scrollTo(0, 0);
      setUnveiling();
      setOpeningDone(); // the hero's words rise while the door fades
      setLeaving(true);
      window.setTimeout(() => setGone(true), fade);
    },
    [setOpeningDone, setUnveiling],
  );

  // the film has ended on the gold DRUK: glide that frame into the hero's place, then hand over
  const settle = useCallback(() => {
    if (done.current) return;
    setSettling(true);
    window.setTimeout(() => finish(500), 1350);
  }, [finish]);

  // already seen this visit (or reduced motion): straight in
  useEffect(() => {
    if (!skipped()) return;
    done.current = true;
    setOpeningDone();
  }, [setOpeningDone]);

  // play; a scroll, a swipe or a key goes straight in
  useEffect(() => {
    if (skipped() || tall === null) return;
    const v = video.current;
    v?.play().catch(() => window.setTimeout(() => finish(), 1200));
    const go = () => finish();
    const key = (e: KeyboardEvent) => ["ArrowDown", "PageDown", " ", "Enter", "Escape"].includes(e.key) && go();
    const giveUp = window.setTimeout(go, GIVE_UP_MS);
    // once the film is really playing it runs to its end; the timer only guards a film that never comes
    const playing = () => clearTimeout(giveUp);
    v?.addEventListener("playing", playing, { once: true });
    window.addEventListener("wheel", go, { passive: true });
    window.addEventListener("touchmove", go, { passive: true });
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(giveUp);
      v?.removeEventListener("playing", playing);
      window.removeEventListener("wheel", go);
      window.removeEventListener("touchmove", go);
      window.removeEventListener("keydown", key);
    };
  }, [tall, finish]);

  if (gone) return null;
  const film = tall ? FILM.tall : FILM.wide;
  return (
    <div
      className={`dr-opening fixed inset-0 z-[80] bg-noir transition-opacity ease-out motion-reduce:transition-none ${settling ? "duration-500" : "duration-700"} ${leaving ? "pointer-events-none opacity-0" : "opacity-100"}`}
      role="dialog"
      aria-label="DRUK"
    >
      <div className={`dr-brand dr-brand-move absolute inset-0 ${settling ? "dr-brand-fit" : ""}`}>
      {tall !== null && (
        <video
          ref={video}
          key={film.src}
          src={film.src}
          poster={film.poster}
          muted
          playsInline
          preload="auto"
          onEnded={settle}
          className="absolute inset-0 h-full w-full object-cover"
          aria-hidden
        />
      )}
      </div>
      <button
        onClick={() => finish()}
        className={`${settling ? "opacity-0" : ""} absolute right-5 top-5 text-[0.66rem] uppercase tracking-[0.35em] text-ivory/55 transition hover:text-ivory md:right-8 md:top-7`}
      >
        {t("opening.skip")}
      </button>
    </div>
  );
}
