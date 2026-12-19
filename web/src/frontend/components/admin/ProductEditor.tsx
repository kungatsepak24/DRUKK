"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Field, Notice } from "@/frontend/components/ui/Form";
import { CATEGORIES, COLOURS, OPENING_STOCK, TYPES, sizesForType, type CategoryId, type ColourFamily, type Photo, type ProductType } from "@/shared/catalog";
import { adminDeleteProduct, adminProductForEditing, adminSaveProduct } from "@/backend/actions/admin";
import { refreshCatalogue } from "@/frontend/state/live";

/**
 * Add a new piece to the shop — or change one added before — in one panel, mostly by
 * tapping: drop the photos in, choose its collection, kind and colour, type the name, price,
 * how many of each size there are and a few words, and save. It appears in the collection
 * straight away.
 */

type SizeRow = { size: string; stock: string };

type Draft = {
  name: string;
  category: CategoryId;
  type: ProductType;
  price: string;
  colour: string;
  colourFamily: ColourFamily | null;
  blurb: string;
  details: string;
  sizes: SizeRow[];
  photos: Photo[];
  active: boolean;
};

const defaultSizes = (t: ProductType): SizeRow[] => sizesForType(t).map((size) => ({ size, stock: String(OPENING_STOCK) }));

const EMPTY: Draft = { name: "", category: "winter", type: "hoodie", price: "", colour: "", colourFamily: null, blurb: "", details: "", sizes: defaultSizes("hoodie"), photos: [], active: true };

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`border px-4 py-2 text-[0.75rem] tracking-[0.04em] transition-colors ${on ? "border-gold-light bg-gold-light text-noir" : "border-ivory/25 text-ivory/75 hover:border-gold-light/70 hover:text-ivory"}`}
    >
      {children}
    </button>
  );
}

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <p className="text-[0.6rem] uppercase tracking-[0.3em] text-ivory/55">
      {children}
      {hint && <span className="ml-2 normal-case tracking-normal text-ivory/35">{hint}</span>}
    </p>
  );
}

type Upload = { key: string; name: string; preview: string; error?: string };

export default function ProductEditor({ slug, onClose, onSaved }: { slug?: string; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<Draft>(EMPTY);
  const [loading, setLoading] = useState(!!slug);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  /** a launch piece's own photo, shown until uploads replace it */
  const [launchPhotos, setLaunchPhotos] = useState<Photo[] | null>(null);
  const [isLaunch, setIsLaunch] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  // editing: fill the form with the piece as it is
  useEffect(() => {
    if (!slug) return;
    let alive = true;
    adminProductForEditing(slug).then((r) => {
      if (!alive) return;
      setLoading(false);
      if (!r.ok) return setError(r.error);
      const p = r.data;
      setLaunchPhotos(p.launchPhotos);
      setIsLaunch(!p.added);
      setD({
        name: p.name,
        category: p.category,
        type: p.type,
        price: String(p.price),
        colour: p.colour,
        colourFamily: p.colourFamily,
        blurb: p.blurb,
        details: p.details.join("\n"),
        sizes: p.sizes.length ? p.sizes.map((x) => ({ size: x.size, stock: String(x.stock) })) : defaultSizes(p.type),
        photos: p.photos ?? [],
        active: p.active,
      });
    });
    return () => {
      alive = false;
    };
  }, [slug]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  /** each photo goes up on its own, side by side; it joins the list the moment it is stored */
  const addFiles = (files: FileList | File[]) => {
    const list = [...files].filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|avif)$/i.test(f.name));
    if (!list.length) return setError("Those files are not photos. Please choose JPG, PNG or WebP pictures.");
    setError(null);
    for (const f of list) {
      const key = `${f.name}-${f.size}-${Math.random()}`;
      setUploads((u) => [...u, { key, name: f.name, preview: URL.createObjectURL(f) }]);
      const body = new FormData();
      body.append("photo", f);
      fetch("/api/admin/photos", { method: "POST", body })
        .then(async (r) => {
          const j = await r.json().catch(() => ({ error: "The upload did not finish." }));
          if (!r.ok) throw new Error(j.error ?? "The upload did not finish.");
          setD((x) => ({ ...x, photos: [...x.photos, j as Photo].slice(0, 8) }));
          setUploads((u) => u.filter((x) => x.key !== key));
        })
        .catch((e: Error) => setUploads((u) => u.map((x) => (x.key === key ? { ...x, error: e.message } : x))));
    }
  };

  const move = (from: number, to: number) =>
    setD((x) => {
      const photos = [...x.photos];
      const [p] = photos.splice(from, 1);
      photos.splice(to, 0, p);
      return { ...x, photos };
    });

  const save = async () => {
    setBusy(true);
    setError(null);
    const r = await adminSaveProduct({
      slug,
      name: d.name,
      category: d.category,
      type: d.type,
      price: d.price === "" ? undefined : Number(d.price),
      colour: d.colour,
      colourFamily: d.colourFamily ?? undefined,
      blurb: d.blurb,
      details: d.details
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
      sizes: d.sizes.filter((x) => x.size.trim()).map((x) => ({ size: x.size.trim(), stock: x.stock === "" ? 0 : Number(x.stock) })),
      photos: d.photos,
      active: d.active,
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setSaved(r.data.slug);
    refreshCatalogue();
    onSaved();
  };

  const waiting = uploads.some((u) => !u.error);
  const total = d.sizes.reduce((n, x) => n + (Number(x.stock) || 0), 0);
  const setRow = (k: number, row: Partial<SizeRow>) => set("sizes", d.sizes.map((x, i) => (i === k ? { ...x, ...row } : x)));

  return (
    <div className="fixed inset-0 z-[90]" role="dialog" aria-label={slug ? "Edit piece" : "Add a new piece"}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <aside className="dr-room dr-room-umber absolute inset-y-0 right-0 w-full max-w-2xl overflow-y-auto p-6 md:p-10" data-lenis-prevent>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[0.62rem] uppercase tracking-[0.35em] text-gold-light">Products</p>
            <h2 className="font-royal mt-2 text-3xl uppercase italic text-ivory">{slug ? (d.name ? `Edit · ${d.name}` : "Edit piece") : "A new piece"}</h2>
          </div>
          <button onClick={onClose} className="text-[0.62rem] uppercase tracking-[0.3em] text-ivory/60 hover:text-ivory">
            Close
          </button>
        </div>

        {saved ? (
          <div className="mt-12 space-y-6">
            <p className="font-serif text-3xl italic text-ivory">{slug ? "Saved." : "It is in the shop."}</p>
            <p className="text-sm text-ivory/60">{d.active ? "Customers can see it in the collection now." : "It is saved but switched off, so customers do not see it yet."}</p>
            <div className="flex flex-wrap gap-3">
              {d.active && (
                <Link href={`/product/${saved}`} target="_blank" className="dr-oval text-gold-light hover:bg-gold-light hover:text-noir">
                  View it in the shop ↗
                </Link>
              )}
              {!slug && (
                <Button
                  variant="line"
                  className="text-ivory"
                  onClick={() => {
                    setD(EMPTY);
                    setSaved(null);
                  }}
                >
                  Add another piece
                </Button>
              )}
              <Button variant="line" className="text-ivory" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        ) : loading ? (
          <p className="mt-10 text-ivory/50">Loading…</p>
        ) : (
          <div className="mt-8 space-y-9">
            {/* 1 · photos */}
            <section className="space-y-4">
              <Label hint="the first one is the main photo · up to 8">Photos</Label>
              {launchPhotos?.[0] && d.photos.length === 0 && (
                <div className="flex items-center gap-4">
                  <span className="relative block aspect-[4/5] w-24 shrink-0 overflow-hidden border border-ivory/15 bg-[#e7e3dc]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={launchPhotos[0].thumb} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  </span>
                  <p className="text-[0.78rem] leading-relaxed text-ivory/55">The current photo. Upload real photographs below and they replace it.</p>
                </div>
              )}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  addFiles(e.dataTransfer.files);
                }}
                onClick={() => input.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
                className={`grid cursor-pointer place-items-center border border-dashed px-6 py-9 text-center transition-colors ${drag ? "border-gold-light bg-gold/10" : "border-ivory/30 hover:border-gold-light/70"}`}
              >
                <span className="text-3xl font-light text-gold-light">+</span>
                <span className="mt-2 text-sm text-ivory/80">Drop photos here, or click to choose them</span>
                <span className="mt-1 text-[0.72rem] text-ivory/40">JPG, PNG or WebP · straight from the phone is fine — we resize them</span>
                <input
                  ref={input}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
              {(d.photos.length > 0 || uploads.length > 0) && (
                <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {d.photos.map((ph, k) => (
                    <li key={ph.src} className="group relative aspect-[4/5] overflow-hidden border border-ivory/15 bg-[#e7e3dc]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ph.thumb} alt="" className="absolute inset-0 h-full w-full object-cover" />
                      {k === 0 && <span className="absolute left-1.5 top-1.5 bg-gold-light px-1.5 py-0.5 text-[0.6rem] uppercase tracking-[0.2em] text-noir">Main</span>}
                      <div className="absolute inset-x-0 bottom-0 flex justify-between bg-noir/75 px-1.5 py-1 text-[0.7rem] text-ivory">
                        <button type="button" disabled={k === 0} onClick={() => move(k, k - 1)} className="px-1 disabled:opacity-25" aria-label="Move left">
                          ←
                        </button>
                        {k > 0 ? (
                          <button type="button" onClick={() => move(k, 0)} className="text-[0.6rem] uppercase tracking-[0.15em] hover:text-gold-light">
                            Make main
                          </button>
                        ) : (
                          <span />
                        )}
                        <button type="button" disabled={k === d.photos.length - 1} onClick={() => move(k, k + 1)} className="px-1 disabled:opacity-25" aria-label="Move right">
                          →
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => set("photos", d.photos.filter((x) => x.src !== ph.src))}
                        className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-noir/80 text-ivory hover:bg-ruby"
                        aria-label="Remove this photo"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                  {uploads.map((u) => (
                    <li key={u.key} className="relative aspect-[4/5] overflow-hidden border border-ivory/15 bg-noir">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u.preview} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
                      <span className="absolute inset-0 grid place-items-center p-2 text-center text-[0.65rem] text-ivory">
                        {u.error ? (
                          <span>
                            <span className="block text-[#f2a7ae]">{u.error}</span>
                            <button type="button" onClick={() => setUploads((x) => x.filter((y) => y.key !== u.key))} className="mt-2 underline">
                              Dismiss
                            </button>
                          </span>
                        ) : (
                          "Uploading…"
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 2 · what it is */}
            <section className="space-y-4">
              <Label>Collection</Label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((k) => (
                  <Chip key={k.id} on={d.category === k.id} onClick={() => set("category", k.id)}>
                    {k.name}
                  </Chip>
                ))}
              </div>
              <Label>What is it?</Label>
              <div className="flex flex-wrap gap-2">
                {TYPES.map((k) => (
                  <Chip
                    key={k.id}
                    on={d.type === k.id}
                    // a new piece takes the usual sizes for its kind; an existing one keeps its own
                    onClick={() => setD((x) => ({ ...x, type: k.id, ...(!slug && { sizes: defaultSizes(k.id) }) }))}
                  >
                    {k.label}
                  </Chip>
                ))}
              </div>
            </section>

            {/* 3 · name and price */}
            <section className="grid gap-6 sm:grid-cols-[1fr_10rem]">
              <Field label="Name" value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="Essential Hoodie — Black" maxLength={60} />
              <Field label="Price" prefix="₹" inputMode="numeric" value={d.price} onChange={(e) => set("price", e.target.value.replace(/\D/g, ""))} placeholder="2999" />
            </section>

            {/* 3b · sizes and stock */}
            <section className="space-y-4">
              <Label hint={`${total} in stock in all`}>Sizes and stock</Label>
              <ul className="grid gap-2 sm:grid-cols-2">
                {d.sizes.map((row, k) => (
                  <li key={k} className="flex items-center gap-3 border border-ivory/15 px-3 py-2">
                    <input
                      value={row.size}
                      onChange={(e) => setRow(k, { size: e.target.value.slice(0, 20) })}
                      aria-label="Size"
                      className="w-24 bg-transparent text-[0.95rem] font-medium text-ivory outline-none"
                    />
                    <input
                      value={row.stock}
                      inputMode="numeric"
                      onChange={(e) => setRow(k, { stock: e.target.value.replace(/\D/g, "").slice(0, 5) })}
                      aria-label={`How many in size ${row.size}`}
                      className="w-16 border-b border-ivory/25 bg-transparent text-right text-[0.95rem] text-ivory outline-none focus:border-gold"
                    />
                    <span className="text-[0.7rem] text-ivory/45">in stock</span>
                    <button type="button" onClick={() => set("sizes", d.sizes.filter((_, i) => i !== k))} className="ml-auto text-ivory/40 hover:text-[#f2a7ae]" aria-label={`Remove size ${row.size}`}>
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => set("sizes", [...d.sizes, { size: "", stock: "0" }])} className="dr-link text-[0.66rem] uppercase tracking-[0.28em] text-gold-light">
                + Add a size
              </button>
            </section>

            {/* 4 · colour */}
            <section className="space-y-4">
              <Label>Main colour</Label>
              <div className="flex flex-wrap gap-3">
                {COLOURS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => set("colourFamily", c.id)}
                    aria-pressed={d.colourFamily === c.id}
                    className={`flex items-center gap-2 border px-3 py-1.5 text-[0.75rem] transition-colors ${d.colourFamily === c.id ? "border-gold-light text-ivory" : "border-ivory/20 text-ivory/65 hover:border-ivory/50"}`}
                  >
                    <span className="h-4 w-4 rounded-full border border-ivory/30" style={{ background: c.hex }} />
                    {c.name}
                  </button>
                ))}
              </div>
              <Field label="Colours in words (optional)" value={d.colour} onChange={(e) => set("colour", e.target.value)} placeholder="Black with a bone print" maxLength={120} />
            </section>

            {/* 7 · words */}
            <section className="space-y-6">
              <label className="block">
                <Label>Description</Label>
                <textarea
                  value={d.blurb}
                  onChange={(e) => set("blurb", e.target.value)}
                  rows={3}
                  maxLength={600}
                  placeholder="Black hoodie with a small DRUK mark on the chest."
                  className="mt-2 w-full resize-y border-b border-ivory/25 bg-transparent py-2 text-[0.98rem] text-ivory outline-none placeholder:text-ivory/30 focus:border-gold"
                />
              </label>
              <label className="block">
                <Label hint="one per line (optional)">Details</Label>
                <textarea
                  value={d.details}
                  onChange={(e) => set("details", e.target.value)}
                  rows={3}
                  placeholder={"Relaxed fit\nKangaroo pocket\nRibbed cuffs and hem"}
                  className="mt-2 w-full resize-y border-b border-ivory/25 bg-transparent py-2 text-[0.98rem] text-ivory outline-none placeholder:text-ivory/30 focus:border-gold"
                />
              </label>
            </section>

            {/* 8 · on sale */}
            <label className="flex cursor-pointer items-center gap-3 text-sm text-ivory/80">
              <input type="checkbox" checked={d.active} onChange={(e) => set("active", e.target.checked)} className="h-4 w-4 accent-[#ede8de]" />
              Show it in the shop
            </label>

            {error && <Notice>{error}</Notice>}
            <div className="flex flex-wrap items-center gap-4 border-t border-ivory/10 pt-6">
              <Button busy={busy} disabled={waiting} onClick={save}>
                {slug ? "Save changes" : "Add to the shop"}
              </Button>
              {waiting && <span className="text-[0.75rem] text-ivory/50">Waiting for the photos to finish…</span>}
              {slug && (
                <Button
                  variant="line"
                  className="ml-auto text-ivory/60 hover:border-[#f2a7ae] hover:text-[#f2a7ae]"
                  busy={deleting}
                  onClick={async () => {
                    if (!confirm(`Delete “${d.name}”?\n\nIt leaves the shop, bags and wishlists. Old orders keep it, and you can restore it from “Deleted pieces” on the Products page.`)) return;
                    setDeleting(true);
                    const r = await adminDeleteProduct(slug);
                    setDeleting(false);
                    if (!r.ok) return setError(r.error);
                    refreshCatalogue();
                    onSaved();
                    onClose();
                  }}
                >
                  Delete this piece
                </Button>
              )}
            </div>
            {isLaunch && <p className="text-[0.72rem] text-ivory/40">This is one of the launch pieces — your changes here replace its original words and photo.</p>}
          </div>
        )}
      </aside>
    </div>
  );
}
