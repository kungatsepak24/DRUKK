"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { create } from "zustand";
import { assetFile } from "@/shared/assets";
import { useT } from "@/frontend/i18n";

/**
 * Soft royal music (A1) belongs to the story (shot 2), and only by the visitor's choice.
 * Nothing about sound shows anywhere else on the site. While the story fills the screen a
 * small "Play music" control waits in the corner; if they play it, the music stays with
 * the story: it fades away when they scroll out and comes back when they return, until they
 * stops it.
 */
type Music = { on: boolean; inStory: boolean; set: (on: boolean) => void; setInStory: (v: boolean) => void };
export const useMusic = create<Music>((set) => ({
  on: false,
  inStory: false,
  set: (on) => set({ on }),
  setInStory: (inStory) => set({ inStory }),
}));

function Bars({ on }: { on: boolean }) {
  return (
    <span className="flex h-3 items-end gap-[2px]" aria-hidden>
      {[0, 1, 2].map((k) => (
        <span
          key={k}
          className="block h-full w-[2px] origin-bottom bg-current"
          style={{ animation: on ? `dr-bars 0.9s ease-in-out ${k * 0.15}s infinite` : "none", transform: on ? undefined : "scaleY(0.35)" }}
        />
      ))}
    </span>
  );
}

export default function Sound() {
  const t = useT();
  const on = useMusic((s) => s.on);
  const inStory = useMusic((s) => s.inStory);
  const set = useMusic((s) => s.set);
  const audio = useRef<HTMLAudioElement | null>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const file = assetFile("A1");
  const playing = on && inStory;

  useEffect(() => {
    if (!file) return;
    const a = new Audio(file.src);
    a.loop = true;
    a.volume = 0;
    a.preload = "none";
    audio.current = a;
    return () => {
      a.pause();
      audio.current = null;
    };
  }, [file]);

  // music only while they are in the story, and only if they asked for it
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    gsap.killTweensOf(a);
    if (playing) {
      a.play().catch(() => set(false));
      gsap.to(a, { volume: 0.55, duration: 2.2, ease: "sine.out" });
    } else {
      gsap.to(a, { volume: 0, duration: 0.9, onComplete: () => a.pause() });
    }
  }, [playing, set]);

  // the control arrives with the story and leaves with it
  useEffect(() => {
    if (pill.current) gsap.to(pill.current, { autoAlpha: inStory ? 1 : 0, y: inStory ? 0 : 12, duration: 0.6, ease: "expo.out" });
  }, [inStory]);

  // pause with the tab
  useEffect(() => {
    const v = () => {
      const a = audio.current;
      if (!a || !playing) return;
      if (document.hidden) a.pause();
      else a.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", v);
    return () => document.removeEventListener("visibilitychange", v);
  }, [playing]);

  if (!file) return null;
  return (
    <button
      ref={pill}
      onClick={() => set(!on)}
      className="invisible fixed bottom-5 left-5 z-[85] flex items-center gap-3 text-[0.6rem] uppercase tracking-[0.35em] text-white opacity-0 mix-blend-difference md:bottom-7 md:left-8"
      aria-pressed={on}
      aria-hidden={!inStory}
      tabIndex={inStory ? 0 : -1}
    >
      <Bars on={playing} />
      {on ? t("sound.stop") : t("sound.play")}
    </button>
  );
}
