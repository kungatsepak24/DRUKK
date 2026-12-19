"use client";

import Link from "next/link";
import { useState } from "react";
import { Crest } from "@/frontend/components/brand/Logo";
import { LANGS, MULTILINGUAL, useLang, useT } from "@/frontend/i18n";
import { CATEGORIES } from "@/shared/catalog";
import { SITE, contactEmail, whatsappLink } from "@/shared/site";
import { subscribe } from "@/backend/actions/newsletter";

type FooterLink = { label: string; href: string; external?: boolean };

/** Help links that exist only once their accounts do (a WhatsApp number, a real email, Instagram). */
function helpLinks(): FooterLink[] {
  const chat = whatsappLink("Hello DRUK!");
  const email = contactEmail();
  return [
    { label: "Shipping & cash on delivery", href: "/collection#help" },
    ...(chat ? [{ label: "Chat on WhatsApp", href: chat, external: true }] : []),
    ...(email ? [{ label: email, href: `mailto:${email}`, external: true }] : []),
    ...(SITE.instagram ? [{ label: `Instagram @${SITE.instagram}`, href: `https://instagram.com/${SITE.instagram}`, external: true }] : []),
  ];
}

const COLS: { title: string; links: FooterLink[] }[] = [
  { title: "Shop", links: [...CATEGORIES.map((c) => ({ label: c.plural, href: `/collection?category=${c.id}` })), { label: "Everything", href: "/collection" }] },
  { title: "Help", links: helpLinks() },
  {
    title: "DRUK",
    links: [
      { label: "Wishlist", href: "/wishlist" },
      { label: "Your account", href: "/account" },
    ],
  },
];

/** The footer: the mark, the promise, the links, drop alerts — black, quiet, and the name carved across the foot. */
export default function Footer() {
  const t = useT();
  const { lang, setLang } = useLang();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <footer className="dr-grain relative overflow-hidden bg-noir text-ivory" data-tone="dark">
      <div className="relative px-6 pb-20 pt-24 md:px-[5vw] md:pb-12 md:pt-32">
        <div className="flex flex-col items-center text-center">
          <Crest className="h-20 md:h-24" />
          <p className="font-serif mt-8 max-w-xl text-[clamp(1.2rem,1.9vw,1.6rem)] leading-snug text-ivory/80">{t("footer.tagline")}</p>
        </div>

        <div className="mx-auto mt-20 grid max-w-6xl gap-12 border-t border-ivory/10 pt-14 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.4fr]">
          {COLS.map((c) => (
            <div key={c.title}>
              <p className="text-[0.62rem] uppercase tracking-[0.4em] text-ivory/45">{c.title}</p>
              <ul className="mt-6 space-y-3 text-[0.95rem] text-ivory/75">
                {c.links.map((l) => (
                  <li key={l.label}>
                    {l.external ? (
                      <a href={l.href} target="_blank" rel="noreferrer" className="dr-link-in transition hover:text-ivory">
                        {l.label}
                      </a>
                    ) : (
                      <Link href={l.href} className="dr-link-in transition hover:text-ivory">
                        {l.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <p className="text-[0.62rem] uppercase tracking-[0.4em] text-ivory/45">{t("footer.newsletter")}</p>
            <p className="mt-6 text-[0.95rem] leading-relaxed text-ivory/70">New drops, restocks and stories — only when there is something worth saying.</p>
            {sent ? (
              <p className="mt-6 text-[0.95rem] text-ivory">You&rsquo;re in. We&rsquo;ll write when the next drop lands.</p>
            ) : (
              <form
                className="mt-6 flex border-b border-ivory/30 focus-within:border-ivory"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const company = (new FormData(e.currentTarget).get("company") as string) ?? "";
                  setBusy(true);
                  setError(null);
                  const r = await subscribe({ email, company });
                  setBusy(false);
                  if (r.ok) setSent(true);
                  else setError(r.error);
                }}
              >
                {/* left empty by people, filled by bots */}
                <input name="company" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("footer.email")}
                  className="min-w-0 flex-1 bg-transparent py-3 text-sm text-ivory outline-none placeholder:text-ivory/40"
                  aria-label={t("footer.email")}
                />
                <button disabled={busy} className="py-3 pl-4 text-[0.66rem] font-semibold uppercase tracking-[0.3em] text-ivory transition hover:text-gold disabled:opacity-50">
                  {t("footer.subscribe")}
                </button>
              </form>
            )}
            {error && <p className="mt-3 text-[0.8rem] text-[#f2a7ae]">{error}</p>}
          </div>
        </div>

        {/* the name, carved across the foot of the page */}
        <p
          className="font-royal pointer-events-none mt-24 select-none text-center text-[22vw] leading-[0.8] tracking-[0.02em] text-transparent md:mt-28"
          style={{ WebkitTextStroke: "1px rgba(237,232,222,0.18)" }}
          aria-hidden
        >
          DRUK
        </p>

        <div className="mt-10 flex flex-col items-center justify-between gap-5 border-t border-ivory/10 pt-6 text-[0.7rem] text-ivory/45 md:flex-row">
          <p>DRUK · Rooted in Culture. Made for Now. · Prices in INR · Cash on delivery</p>
          {MULTILINGUAL && (
            <div className="flex flex-wrap justify-center gap-4">
              {LANGS.map((l) => (
                <button key={l.code} onClick={() => setLang(l.code)} className={`transition hover:text-ivory ${l.code === lang ? "text-ivory" : ""}`}>
                  {l.native}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
