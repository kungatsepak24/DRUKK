"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import bo from "./translations/bo.json";

/**
 * The site's languages: English, and Tibetan (bo) — which appears on its own as soon as its words
 * are in src/frontend/translations/bo.json (translated and checked by a native speaker; the list
 * of every phrase to translate is plan/translation-bo.json). Until then the switchers stay hidden.
 */
const ALL_LANGS = [
  { code: "en", label: "English", native: "English" },
  { code: "bo", label: "Tibetan", native: "བོད་ཡིག" },
] as const;

export type Lang = (typeof ALL_LANGS)[number]["code"];

/** Interface words. Long-form story copy stays in English until reviewed by native speakers. */
const en = {
  "nav.home": "Home",
  "nav.winter": "Winter",
  "nav.summer": "Summer",
  "nav.collection": "Collection",
  "nav.login": "Log in",
  "nav.account": "Account",
  "nav.bag": "Bag",
  "nav.wishlist": "Wishlist",
  "nav.menu": "Menu",
  "nav.close": "Close",
  "lang.label": "Language",
  "opening.scroll": "Scroll to unveil",
  "opening.skip": "Skip",
  "hero.eyebrow": "Contemporary streetwear · Himalayan roots",
  "hero.title1": "Rooted in Culture.",
  "hero.title2": "Made for Now.",
  "hero.cta": "Shop DRUK 01",
  "sound.on": "Sound on",
  "sound.off": "Sound off",
  "sound.play": "Play music",
  "sound.stop": "Stop music",
  "product.add": "Add to bag",
  "product.wish": "Save to wishlist",
  "product.wished": "Saved",
  "product.gift": "Gift wrap",
  "product.size": "Size",
  "product.freeShip": "Free shipping above ₹4,000",
  "product.cod": "Cash on delivery available",
  "product.details": "Details",
  "product.care": "Care",
  "product.shipping": "Shipping & returns",
  "product.more": "You may also like",
  "footer.tagline": "We are not here to recreate the past. We are here to carry our roots into the future.",
  "footer.newsletter": "Drop alerts",
  "footer.subscribe": "Subscribe",
  "footer.email": "Your email",
} as const;

export type Key = keyof typeof en;
type Dict = Partial<Record<Key, string>>;

const DICTS: Record<Lang, Dict> = { en, bo: bo as Dict };

/** the languages that have their words — English always */
export const LANGS = ALL_LANGS.filter((l) => l.code === "en" || Object.keys(DICTS[l.code]).length > 0);
export const MULTILINGUAL = LANGS.length > 1;

type LangState = { lang: Lang; setLang: (l: Lang) => void };

export const useLang = create<LangState>()(
  persist((set) => ({ lang: "en", setLang: (lang) => set({ lang }) }), { name: "dr-lang", skipHydration: true }),
);

export function useT() {
  const lang = useLang((s) => s.lang);
  const d = DICTS[lang] ?? en;
  return (key: Key, vars?: Record<string, string>) => {
    let s: string = d[key] ?? en[key];
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
    return s;
  };
}
