import { categoryById, typeById, type Product } from "./catalog";

/** the words a piece can be found by: its name, kind, collection, colour and description */
const haystack = (p: Product) => [p.name, typeById(p.type).label, typeById(p.type).plural, categoryById(p.category).name, p.colour, p.colourFamily, p.blurb].join(" ").toLowerCase();

/** every word typed must appear (so "black hoodie" finds black hoodies); best matches — in the name — first */
export function searchPieces(pieces: Product[], query: string): Product[] {
  const words = query.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const stem = (w: string) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w);
  return pieces
    .map((p) => ({ p, hay: haystack(p), name: p.name.toLowerCase() }))
    .filter(({ hay }) => words.every((w) => hay.includes(stem(w))))
    .sort((a, b) => words.filter((w) => b.name.includes(stem(w))).length - words.filter((w) => a.name.includes(stem(w))).length)
    .map(({ p }) => p);
}
