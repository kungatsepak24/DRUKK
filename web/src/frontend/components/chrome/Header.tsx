"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { Wordmark } from "@/frontend/components/brand/Logo";
import { LANGS, MULTILINGUAL, useLang, useT, type Key } from "@/frontend/i18n";
import { useShop } from "@/frontend/state/shop";
import { getLenis } from "@/frontend/providers/Providers";
import { useSession } from "@/frontend/auth-client";

const NAV: { key: Key; href: string }[] = [
  { key: "nav.home", href: "/" },
  { key: "nav.winter", href: "/collection?category=winter" },
  { key: "nav.summer", href: "/collection?category=summer" },
];

/** thin-line glyphs, drawn in the header's own colour */
function HeartIcon({ filled }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.3} aria-hidden>
      <path d="M12 20.3s-7.6-4.6-7.6-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.6 2.7c0 5.6-7.6 10.2-7.6 10.2Z" strokeLinejoin="round" />
    </svg>
  );
}
function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.3} aria-hidden>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" strokeLinecap="round" />
    </svg>
  );
}
function BagIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.3} aria-hidden>
      <path d="M5.2 8.2h13.6l-1 12.3H6.2L5.2 8.2Z" strokeLinejoin="round" />
      <path d="M8.8 10.6V7a3.2 3.2 0 0 1 6.4 0v3.6" strokeLinecap="round" />
    </svg>
  );
}


function LanguageSwitch({ light }: { light: boolean }) {
  const { lang, setLang } = useLang();
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);
  const current = LANGS.find((l) => l.code === lang)!;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 py-2 text-[0.72rem] uppercase tracking-[0.18em]" aria-label={t("lang.label")} aria-expanded={open}>
        {current.code === "en" ? "EN" : current.native}
        <svg viewBox="0 0 10 6" className={`h-1.5 w-2.5 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor">
          <path d="M1 1l4 4 4-4" />
        </svg>
      </button>
      <div
        className={`absolute right-0 top-full mt-3 w-52 origin-top-right border p-2 shadow-2xl transition-all duration-300 ${light ? "border-ink/10 bg-pearl text-ink" : "border-gold/25 bg-noir/95 text-ivory backdrop-blur-xl"} ${open ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0"}`}
        role="menu"
      >
        <p className="px-3 pb-2 pt-1 text-[0.6rem] uppercase tracking-[0.35em] opacity-50">{t("lang.label")}</p>
        {LANGS.map((l) => (
          <button
            key={l.code}
            role="menuitemradio"
            aria-checked={l.code === lang}
            onClick={() => {
              setLang(l.code);
              setOpen(false);
            }}
            className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition hover:bg-gold/10 ${l.code === lang ? "text-gold" : ""}`}
          >
            <span>{l.native}</span>
            <span className="text-[0.6rem] uppercase tracking-widest opacity-45">{l.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function MobileMenu({ open, go }: { open: boolean; go: (href: string) => void }) {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const { lang, setLang } = useLang();
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (open) {
      gsap.set(el, { visibility: "visible" });
      gsap.fromTo(el, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.9, ease: "expo.inOut" });
      gsap.fromTo(el.querySelectorAll(".mm-i"), { yPercent: 110 }, { yPercent: 0, duration: 1, ease: "expo.out", stagger: 0.05, delay: 0.35 });
    } else {
      gsap.to(el, { clipPath: "inset(0 0 100% 0)", duration: 0.7, ease: "expo.inOut", onComplete: () => void gsap.set(el, { visibility: "hidden" }) });
    }
  }, [open]);
  const { data: session } = useSession();
  const links: { key: Key; href: string }[] = [...NAV, { key: "nav.collection", href: "/collection" }, { key: "nav.wishlist", href: "/wishlist" }, { key: session?.user ? "nav.account" : "nav.login", href: "/account" }];
  return (
    <div ref={root} className="invisible fixed inset-0 z-[75] flex flex-col bg-emerald-deep px-7 pb-24 pt-28 text-ivory" style={{ clipPath: "inset(0 0 100% 0)" }} aria-hidden={!open}>
      <nav className="flex flex-col gap-2">
        {links.map((l) => (
          <span key={l.key} className="block overflow-hidden">
            <button onClick={() => go(l.href)} className="mm-i font-royal block py-1 text-left text-[2.3rem] italic leading-tight">
              {t(l.key)}
            </button>
          </span>
        ))}
      </nav>
      {MULTILINGUAL && (
        <div className="mt-auto">
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {LANGS.map((l) => (
              <button key={l.code} onClick={() => setLang(l.code)} className={l.code === lang ? "text-gold-light" : "text-ivory/60"}>
                {l.native}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** The header: the collections on the left, DRUK in the centre, account, wishlist and bag on the right. */
export default function Header() {
  const t = useT();
  // signed in: their first name (or "Account"); otherwise "Log in"
  const { data: session } = useSession();
  const who = session?.user ? session.user.name?.split(" ")[0] || t("nav.account") : t("nav.login");
  const bag = useShop((s) => s.bag);
  const wished = useShop((s) => s.wishlist.length);
  const setBagOpen = useShop((s) => s.setBagOpen);
  const [menu, setMenu] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [solid, setSolid] = useState(false);
  const [light, setLight] = useState(false);
  const path = usePathname();
  const router = useRouter();

  useEffect(() => {
    let last = window.scrollY;
    let raf = 0;
    const readTone = () => {
      raf = 0;
      const hits = document.elementsFromPoint(window.innerWidth / 2, 44);
      const under = hits.find((el) => !el.closest("header") && !el.closest(".dr-opening"));
      setLight(under?.closest("[data-tone]")?.getAttribute("data-tone") === "light");
    };
    const onScroll = () => {
      const y = window.scrollY;
      setSolid(y > 40);
      setHidden(y > last && y > 300);
      last = y;
      if (!raf) raf = requestAnimationFrame(readTone);
    };
    const timers = [0, 150, 600, 1500].map((ms) => setTimeout(readTone, ms));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
    };
  }, [path]);

  const go = (href: string) => {
    setMenu(false);
    if (href === "/" && path === "/") {
      getLenis()?.scrollTo(0, { duration: 1.6 });
      return;
    }
    router.push(href);
  };

  const count = bag.reduce((n, b) => n + b.qty, 0);
  const lightNow = light && !menu;
  const ink = lightNow ? "text-ink" : "text-ivory";
  const bg = !solid || menu ? "bg-transparent" : lightNow ? "bg-pearl/85 backdrop-blur-xl" : "bg-noir/55 backdrop-blur-xl";

  return (
    <>
      <header className={`fixed inset-x-0 top-0 z-[78] transition-[translate,background-color,color] duration-700 ease-[var(--ease-silk)] ${hidden && !menu ? "-translate-y-full" : ""} ${bg} ${ink}`}>
        <div className="grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-6 px-5 md:h-[84px] lg:px-[4vw] xl:px-[5vw]">
          <div className="flex items-center">
            <button onClick={() => setMenu((m) => !m)} className="group flex items-center gap-3 text-[0.72rem] uppercase tracking-[0.2em] lg:hidden" aria-expanded={menu} aria-label={t("nav.menu")}>
              <span className="relative flex h-3 w-6 flex-col justify-between">
                <span className={`h-px w-full bg-current transition-transform duration-500 ${menu ? "translate-y-[5.5px] rotate-45" : ""}`} />
                <span className={`h-px w-full bg-current transition-transform duration-500 ${menu ? "-translate-y-[5.5px] -rotate-45" : ""}`} />
              </span>
              <span className="hidden sm:inline">{menu ? t("nav.close") : t("nav.menu")}</span>
            </button>
            <nav className="hidden items-center gap-5 lg:flex xl:gap-8">
              {NAV.map((n) => (
                <button key={n.key} onClick={() => go(n.href)} className="dr-link-in whitespace-nowrap text-[0.68rem] uppercase tracking-[0.14em] xl:text-[0.72rem] xl:tracking-[0.2em]">
                  {t(n.key)}
                </button>
              ))}
            </nav>
          </div>

          <Link href="/" aria-label="DRUK — home" className={`transition-colors duration-700 ${lightNow ? "text-ink" : "text-gold-light"}`} onClick={() => setMenu(false)}>
            <Wordmark />
          </Link>

          <div className="flex items-center justify-end gap-4 lg:gap-5 xl:gap-7">
            {MULTILINGUAL && (
              <div className="hidden lg:block">
                <LanguageSwitch light={lightNow} />
              </div>
            )}
            <Link href="/account" className="dr-link-in hidden max-w-[9rem] truncate whitespace-nowrap text-[0.72rem] uppercase tracking-[0.2em] lg:inline">
              {who}
            </Link>
            <Link href="/search" className="flex items-center transition-opacity hover:opacity-70" aria-label="Search" title="Search">
              <SearchIcon />
            </Link>
            <Link href="/wishlist" className="relative flex items-center transition-opacity hover:opacity-70" aria-label={`${t("nav.wishlist")} (${wished})`} title={t("nav.wishlist")}>
              <HeartIcon filled={wished > 0} />
              {wished > 0 && <span className="absolute -right-2.5 -top-2 min-w-4 rounded-full bg-gold px-1 text-center text-[0.6rem] leading-4 text-noir">{wished}</span>}
            </Link>
            <button onClick={() => setBagOpen(true)} className="dr-link-in flex items-center gap-2 whitespace-nowrap text-[0.72rem] uppercase tracking-[0.2em]" aria-label={`${t("nav.bag")} (${count})`}>
              <BagIcon />
              <span>
                <span className="hidden sm:inline">{t("nav.bag")} </span>({count})
              </span>
            </button>
          </div>
        </div>
      </header>
      <MobileMenu open={menu} go={go} />
    </>
  );
}
