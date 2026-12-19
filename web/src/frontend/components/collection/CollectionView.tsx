"use client";

import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CATEGORIES, COLOURS, ROOM, TYPES, categoryById, inr, type CategoryId, type ColourFamily, type ProductType } from "@/shared/catalog";
import { assetFile, type AssetId } from "@/shared/assets";
import ProductTile from "@/frontend/components/product/ProductTile";
import { useT } from "@/frontend/i18n";
import { useShopPieces } from "@/frontend/state/live";

const PRICES = [
  { id: "under-1500", label: "Under ₹1,500", test: (n: number) => n < 1500 },
  { id: "1500-3000", label: "₹1,500 – ₹3,000", test: (n: number) => n >= 1500 && n <= 3000 },
  { id: "3000-5000", label: "₹3,000 – ₹5,000", test: (n: number) => n > 3000 && n <= 5000 },
  { id: "5000-plus", label: "Above ₹5,000", test: (n: number) => n > 5000 },
] as const;

const SORTS = [
  { id: "featured", label: "Our order" },
  { id: "price-asc", label: "Price, low to high" },
  { id: "price-desc", label: "Price, high to low" },
] as const;

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`whitespace-nowrap border-b py-2 text-[0.68rem] uppercase tracking-[0.22em] transition-colors duration-500 ${on ? "border-gold-light text-gold-light" : "border-transparent text-ivory/50 hover:text-ivory"}`}
    >
      {children}
    </button>
  );
}

/** The film behind the title: the house's own film, or the resting silk for the whole collection. */
function HeaderFilm({ id }: { id: AssetId }) {
  const f = assetFile(id);
  if (!f) return null;
  return (
    <video
      key={id}
      src={f.src}
      poster={f.poster}
      className="absolute inset-0 h-full w-full animate-[dr-fade-in_1.4s_ease_both] object-cover"
      autoPlay
      muted
      loop
      playsInline
      aria-hidden
    />
  );
}

/** The whole collection, on the black of the collection being browsed. Filters live in the address, so any view can be shared. */
export default function CollectionView() {
  const t = useT();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const category = params.get("category") as CategoryId | null;
  const type = params.get("type") as ProductType | null;
  const colour = params.get("colour") as ColourFamily | null;
  const price = params.get("price");
  const sort = params.get("sort") ?? "featured";

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value === null || next.get(key) === value) next.delete(key);
    else next.set(key, value);
    if (key === "category") next.delete("type");
    const qs = next.toString();
    router.replace(qs ? `${path}?${qs}` : path, { scroll: false });
  };

  const pieces = useShopPieces();
  const items = useMemo(() => {
    const pr = PRICES.find((p) => p.id === price);
    const list = pieces.filter(
      (p) =>
        (!category || p.category === category) &&
        (!type || p.type === type) &&
        (!colour || p.colourFamily === colour) &&
        (!pr || pr.test(p.price)),
    );
    if (sort === "price-asc") list.sort((a, b) => a.price - b.price);
    if (sort === "price-desc") list.sort((a, b) => b.price - a.price);
    return list;
  }, [pieces, category, type, colour, price, sort]);

  const c = category ? categoryById(category) : null;
  const ty = type ? TYPES.find((x) => x.id === type) : null;
  // the kinds of piece there are in this collection (or in all of them)
  const typesHere = useMemo(() => TYPES.filter((x) => pieces.some((p) => p.type === x.id && (!category || p.category === category))), [pieces, category]);
  const any = category || type || colour || price;
  const label = (id: CategoryId) => t(`nav.${id}`);
  const room = category ? ROOM[category] : "umber";

  return (
    <main className={`dr-room dr-room-${room} relative min-h-screen transition-colors duration-700`} data-tone="dark">
      {/* the house's film, with its name over it */}
      <header className="dr-grain relative flex h-[min(78svh,760px)] min-h-[520px] items-end overflow-hidden bg-noir px-6 pb-16 md:px-[6vw] md:pb-20">
        <HeaderFilm id={c ? c.film : "K0"} />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(11,9,7,0.6),rgba(11,9,7,0.25)_35%,rgba(11,9,7,0.55)_70%,var(--room-a))]" />
        <div key={`${category}-${type}`} className="relative mx-auto w-full max-w-4xl animate-[fadeUp_0.9s_var(--ease-silk)_both] text-center [text-shadow:0_2px_30px_rgba(0,0,0,0.45)]">
          <p className="text-[0.62rem] uppercase tracking-[0.45em] text-gold-light">{c ? "DRUK 01 · The Collection" : "DRUK 01"}</p>
          <h1 className="font-royal mt-5 text-[clamp(2rem,7vw,6.6rem)] uppercase italic leading-[0.92]">{ty && c ? `${c.name} ${ty.plural}` : ty ? ty.plural : c ? c.plural : "The Collection"}</h1>
          <p className="font-serif mx-auto mt-6 max-w-xl text-[1.2rem] leading-relaxed text-ivory/80 md:text-[1.35rem]">
            {c ? c.line : "Contemporary streetwear, premium minimal design and inspiration from the Himalayan world."}
          </p>
        </div>
      </header>

      {/* filters */}
      <div className="sticky top-0 z-30 border-y border-gold/15 px-6 backdrop-blur-xl md:px-[6vw]" style={{ background: "color-mix(in oklab, var(--room-a) 86%, transparent)" }}>
        <div className="flex items-center gap-7 overflow-x-auto py-2 [scrollbar-width:none]">
          <Chip on={!category} onClick={() => set("category", null)}>
            All
          </Chip>
          {CATEGORIES.map((x) => (
            <Chip key={x.id} on={category === x.id} onClick={() => set("category", x.id)}>
              {label(x.id)}
            </Chip>
          ))}
          <span className="h-5 w-px shrink-0 bg-ivory/15" />
          {typesHere.map((x) => (
            <Chip key={x.id} on={type === x.id} onClick={() => set("type", x.id)}>
              {x.plural}
            </Chip>
          ))}
        </div>
        {/* on a phone this row slides sideways instead of stacking, so the bar stays slim */}
        <div className="flex items-center gap-x-8 overflow-x-auto border-t border-ivory/5 py-3 [scrollbar-width:none] md:flex-wrap md:gap-y-3 md:overflow-visible">
          <div className="flex shrink-0 items-center gap-2 py-1 pl-1" role="group" aria-label="Colour">
            {COLOURS.map((x) => (
              <button
                key={x.id}
                onClick={() => set("colour", x.id)}
                aria-pressed={colour === x.id}
                title={x.name}
                aria-label={x.name}
                className={`h-5 w-5 rounded-full ring-offset-2 ring-offset-[var(--room-a)] transition ${colour === x.id ? "ring-1 ring-gold-light" : "ring-1 ring-ivory/15 hover:ring-ivory/50"}`}
                style={{ background: `radial-gradient(circle at 35% 30%, #ffffff55, transparent 45%), ${x.hex}` }}
              />
            ))}
          </div>
          <div className="flex shrink-0 gap-6">
            {PRICES.map((p) => (
              <Chip key={p.id} on={price === p.id} onClick={() => set("price", p.id)}>
                {p.label}
              </Chip>
            ))}
          </div>
          <label className="flex shrink-0 items-center gap-3 pr-2 text-[0.62rem] uppercase tracking-[0.24em] text-ivory/50 md:ml-auto">
            Sort
            <select value={sort} onChange={(e) => set("sort", e.target.value === "featured" ? null : e.target.value)} className="cursor-pointer bg-transparent text-ivory outline-none [&_option]:bg-noir">
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="flex items-baseline justify-between px-6 pt-12 md:px-[6vw]">
        <p className="text-[0.62rem] uppercase tracking-[0.32em] text-ivory/55">
          {items.length} {items.length === 1 ? "piece" : "pieces"}
          {items.length > 0 && ` · ${inr(Math.min(...items.map((p) => p.price)))} – ${inr(Math.max(...items.map((p) => p.price)))}`}
        </p>
        {any && (
          <button onClick={() => router.replace(path, { scroll: false })} className="dr-link text-[0.62rem] uppercase tracking-[0.32em] text-gold-light">
            Clear all
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="px-6 py-28 text-center md:px-[6vw]">
          <p className="font-serif text-3xl italic text-ivory/60">Nothing quite like that just now.</p>
          <button onClick={() => router.replace(path, { scroll: false })} className="dr-link mt-6 text-[0.66rem] uppercase tracking-[0.35em] text-gold-light">
            See every piece
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-16 px-4 pb-28 pt-10 md:grid-cols-3 md:gap-x-8 md:px-[6vw] xl:grid-cols-4">
          {items.map((p, i) => (
            <div key={p.slug} className="animate-[fadeUp_0.9s_var(--ease-silk)_both]" style={{ animationDelay: `${(i % 8) * 0.05}s` }}>
              <ProductTile product={p} />
            </div>
          ))}
        </div>
      )}

      {/* the small promises, answered before they are asked */}
      <section id="help" className="grid gap-10 px-6 py-20 text-center md:grid-cols-4 md:px-[6vw]" aria-label="Help">
        {[
          ["Free shipping", "On every order above ₹4,000 across India; ₹250 below that."],
          ["Cash on delivery", "Pay when it arrives — no minimum order."],
          ["Easy returns", "Unworn pieces with their tags can be returned within 7 days."],
          ["Wrapped as a gift", "Boxed and wrapped, with a note if you like, on request."],
        ].map(([h, p]) => (
          <div key={h}>
            <span className="mx-auto mb-5 block h-px w-10 bg-gold/50" />
            <p className="font-serif text-2xl text-ivory">{h}</p>
            <p className="mx-auto mt-3 max-w-xs text-sm leading-relaxed text-ivory/55">{p}</p>
          </div>
        ))}
      </section>
    </main>
  );
}

/** What the page shows before the filters are read in the browser. */
export function CollectionFallback() {
  return (
    <main className="dr-room dr-room-umber min-h-screen" data-tone="dark">
      <div className="flex h-[min(78svh,760px)] min-h-[520px] items-end justify-center bg-noir pb-20 text-center">
        <div>
          <p className="text-[0.62rem] uppercase tracking-[0.45em] text-gold-light">DRUK 01</p>
          <h1 className="font-royal mt-5 text-[clamp(2rem,7vw,6.6rem)] uppercase italic leading-[0.92] text-ivory">The Collection</h1>
        </div>
      </div>
    </main>
  );
}
