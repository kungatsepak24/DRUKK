"use client";

import { Suspense, useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useLang } from "@/frontend/i18n";
import { detectTier, OPENING_KEY, useExperience } from "@/frontend/state/experience";
import { usePathname } from "next/navigation";
import { useShop } from "@/frontend/state/shop";

gsap.registerPlugin(ScrollTrigger);

let lenisInstance: Lenis | null = null;
export const getLenis = () => lenisInstance;

export default function Providers({ children }: { children: React.ReactNode }) {
  const lang = useLang((s) => s.lang);
  const openingDone = useExperience((s) => s.openingDone);
  const setTier = useExperience((s) => s.setTier);

  // persisted stores are hydrated after mount to keep server and client HTML identical
  useEffect(() => {
    useLang.persist.rehydrate();
    useShop.persist.rehydrate();
    setTier(detectTier());
    // the opening lives on the home page only: arriving anywhere else (a shared saree,
    // a collection link) goes straight in, and counts as this visit's opening
    if (location.pathname !== "/") {
      try {
        sessionStorage.setItem(OPENING_KEY, "1");
      } catch {}
      document.documentElement.classList.remove("dr-locked");
      document.documentElement.classList.add("dr-skip-opening");
      useExperience.getState().setOpeningDone();
    }
  }, [setTier]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dataset.lang = lang;
  }, [lang]);

  // smooth scroll, synced with GSAP ScrollTrigger
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.9, touchMultiplier: 1.4 });
    lenisInstance = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    if (!useExperience.getState().openingDone) lenis.stop();
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisInstance = null;
    };
  }, []);

  useEffect(() => {
    const l = lenisInstance;
    if (!l) return;
    if (openingDone) {
      l.start();
      ScrollTrigger.refresh();
    } else l.stop();
  }, [openingDone]);

  return (
    <>
      {/* reads the address, so it streams in rather than holding the page */}
      <Suspense fallback={null}>
        <ScrollToTopOnNavigate />
      </Suspense>
      {children}
    </>
  );
}

/**
 * A new page always opens at its top — the smooth scroller must not carry the last page's
 * depth across (that is how "View category" used to land halfway down, at the questions).
 * Back and Forward keep the browser's own memory of where you were.
 */
function ScrollToTopOnNavigate() {
  const path = usePathname();
  const popped = useRef(false);
  useEffect(() => {
    const onPop = () => (popped.current = true);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    if (popped.current) {
      popped.current = false;
      return;
    }
    if (location.hash) return;
    window.scrollTo(0, 0);
    lenisInstance?.scrollTo(0, { immediate: true, force: true });
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [path]);
  return null;
}
