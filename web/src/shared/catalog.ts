/**
 * The catalogue's shape and words. Two collections: Winter and Summer. Two kinds of piece share one shape (`Product`):
 *  - the DRUK 01 launch pieces (src/shared/druk01.ts), with their photos;
 *  - pieces added in the back office (Products → Add a new piece), stored in the database
 *    with uploaded photos (backend/services/products.ts) and merged in by the storefront.
 * Price, stock per size and "on sale" for every piece live in the database and are set in the
 * back office; the figures here are only the opening ones.
 */
import type { AssetId } from "@/shared/assets";
import { DRUK_01 } from "./druk01";
import { OPENING_STOCK, SIZE_SETS } from "./sizes";
export type { AssetId };
export { SIZE_SETS, OPENING_STOCK };

export type CategoryId = "winter" | "summer";
export type ProductType = "tee" | "shirt" | "hoodie" | "zip-hoodie" | "sweatshirt" | "knit" | "jacket" | "fleece" | "puffer" | "trousers" | "accessory";
export type ColourFamily = "black" | "charcoal" | "grey" | "white" | "bone" | "sand" | "brown" | "maroon" | "olive" | "green" | "teal" | "navy" | "blue" | "purple";

export type Category = {
  id: CategoryId;
  name: string;
  plural: string;
  line: string;
  /** the film behind its column in the category section */
  film: AssetId;
};

export const CATEGORIES: Category[] = [
  { id: "winter", name: "Winter", plural: "Winter", line: "Hoodies, fleece, knits and jackets for the cold months.", film: "K1" },
  { id: "summer", name: "Summer", plural: "Summer", line: "Tees, shirts and lighter trousers for long days.", film: "K2" },
];

/** each collection's section is a slightly different black (see .dr-room-* in globals.css) */
export type Room = "emerald" | "maroon" | "indigo" | "umber";
export const ROOM: Record<CategoryId, Room> = { winter: "indigo", summer: "umber" };

export const TYPES: { id: ProductType; label: string; plural: string }[] = [
  { id: "tee", label: "T-shirt", plural: "T-shirts" },
  { id: "shirt", label: "Shirt", plural: "Shirts" },
  { id: "hoodie", label: "Hoodie", plural: "Hoodies" },
  { id: "zip-hoodie", label: "Zip hoodie", plural: "Zip hoodies" },
  { id: "sweatshirt", label: "Sweatshirt", plural: "Sweatshirts" },
  { id: "knit", label: "Knit", plural: "Knits" },
  { id: "jacket", label: "Jacket", plural: "Jackets" },
  { id: "fleece", label: "Fleece", plural: "Fleece" },
  { id: "puffer", label: "Puffer", plural: "Puffers" },
  { id: "trousers", label: "Trousers", plural: "Trousers" },
  { id: "accessory", label: "Accessory", plural: "Accessories" },
];

export const COLOURS: { id: ColourFamily; name: string; hex: string }[] = [
  { id: "black", name: "Black", hex: "#141414" },
  { id: "charcoal", name: "Charcoal", hex: "#3b3a38" },
  { id: "grey", name: "Grey", hex: "#a6a5a2" },
  { id: "white", name: "White", hex: "#f4f2ee" },
  { id: "bone", name: "Bone", hex: "#e8e0cf" },
  { id: "sand", name: "Sand", hex: "#cbb692" },
  { id: "brown", name: "Brown", hex: "#4a3328" },
  { id: "maroon", name: "Maroon", hex: "#6b1f24" },
  { id: "olive", name: "Olive", hex: "#4d5434" },
  { id: "green", name: "Green", hex: "#24402f" },
  { id: "teal", name: "Teal", hex: "#1f4a4c" },
  { id: "navy", name: "Navy", hex: "#1d2a4a" },
  { id: "blue", name: "Blue", hex: "#2f56a6" },
  { id: "purple", name: "Purple", hex: "#5b3f7a" },
];

/** an uploaded photograph: the full picture and a small one for tiles and lists */
export type Photo = { src: string; thumb: string; w: number; h: number };

export type Product = {
  slug: string;
  name: string;
  category: CategoryId;
  type: ProductType;
  price: number;
  colour: string;
  colourFamily: ColourFamily;
  /** the edit on the home page this piece appears in */
  featured?: boolean;
  blurb: string;
  details: string[];
  /** a piece's generated photo from the asset list (the first build's pieces used these) */
  image?: AssetId;
  /** the piece's photos, the first one leading */
  photos?: Photo[];
  /** the sizes it is made in, in order */
  sizes: string[];
  /** units left of each size */
  sizeStock: Record<string, number>;
  /** units left in all sizes together */
  stock: number;
  /** a launch piece held back for review: it carries the endless knot or AI-made lettering */
  review?: "knot" | "script";
  /** added in the back office (not one of the launch pieces) */
  added?: boolean;
  /** a launch piece whose words or photos staff changed in the back office */
  edited?: boolean;
  /** switched off or deleted: kept for old orders, never shown in the shop */
  hidden?: boolean;
};

/** a launch piece as written in druk01.ts — its stock is filled in below */
export type LaunchPiece = Omit<Product, "stock" | "sizeStock">;

const opening = (sizes: readonly string[]) => Object.fromEntries(sizes.map((s) => [s, OPENING_STOCK]));

export const PRODUCTS: Product[] = DRUK_01.map((p) => ({ ...p, sizeStock: opening(p.sizes), stock: p.sizes.length * OPENING_STOCK }));

/** what every piece of a type is cared for with — the label inside each piece has the full instructions */
const CARE_TEXT = {
  wear: "Wash cold and inside out, with similar colours. Do not tumble dry hot; dry flat or in the shade. Do not iron over prints. Full care is on the label inside.",
  knit: "Hand wash cold or use a wool cycle, and dry flat — never hang a wet knit. Full care is on the label inside.",
  outer: "Follow the care label inside — padded and fleece pieces keep their shape best with a gentle cold wash and a slow, low dry.",
  acc: "Spot clean, or hand wash cold. Dry flat.",
};
export const careFor = (t: ProductType) =>
  t === "knit" ? CARE_TEXT.knit : t === "puffer" || t === "fleece" || t === "jacket" ? CARE_TEXT.outer : t === "accessory" ? CARE_TEXT.acc : CARE_TEXT.wear;

/** the sizes a type is made in, for pieces added in the back office */
export const sizesForType = (t: ProductType): string[] => [...(t === "trousers" ? SIZE_SETS.WAIST : t === "accessory" ? SIZE_SETS.ONE : SIZE_SETS.TOP)];

export const productBySlug = (slug: string) => PRODUCTS.find((p) => p.slug === slug);
export const categoryById = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!;
export const typeById = (id: ProductType) => TYPES.find((t) => t.id === id) ?? TYPES[0];
export const featured = (c: CategoryId) => PRODUCTS.filter((p) => p.category === c && p.featured);
export const inr = (n: number) => "₹" + n.toLocaleString("en-IN");
/** "Hoodie · Winter" — the small line under a name */
export const kindLine = (p: Pick<Product, "type" | "category">) => `${typeById(p.type).label} · ${categoryById(p.category).name}`;
/** sold out in every size? */
export const soldOutEverywhere = (p: Pick<Product, "sizeStock">) => Object.values(p.sizeStock).every((n) => n < 1);
