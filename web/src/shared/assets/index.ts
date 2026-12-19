import registry from "./registry.json";
import manifest from "./manifest.json";

/**
 * Every generated image / video on the site has an ID (H1, S3, P7 …) listed in registry.json,
 * listed in registry.json. `npm run media:druk` fills manifest.json from the founder's material;
 * until then each slot renders a labelled placeholder.
 */
export type AssetId = keyof typeof registry;
export type AssetKind = "image" | "video" | "cutout" | "logo" | "audio";
export type AssetMeta = { file: string; kind: AssetKind; ratio: string; label: string; trim?: string };
export type AssetFile = {
  kind: AssetKind;
  src: string;
  poster?: string;
  w?: number;
  h?: number;
  /** seconds, for films */
  duration?: number;
  /** L1 only: the wordmark (DRUK) cut from the master logo */
  wordmark?: { src: string; w: number; h: number };
};

const R = registry as Record<AssetId, AssetMeta>;
const M = manifest as Partial<Record<AssetId, AssetFile>>;

export const assetMeta = (id: AssetId): AssetMeta => R[id];
export const assetFile = (id: AssetId): AssetFile | null => M[id] ?? null;

/** width ÷ height of the real file when it exists, else of the slot it was asked for */
export const assetRatio = (id: AssetId): number => {
  const f = M[id];
  if (f?.w && f?.h) return f.w / f.h;
  const [a, b] = R[id].ratio.split("/").map(Number);
  return a / (b || 1);
};

const EXT: Record<AssetKind, string> = { video: "mp4", image: "png", cutout: "png", logo: "png", audio: "mp3" };
const KIND_LABEL: Record<AssetKind, string> = { video: "Video", image: "Image", cutout: "Cut-out image", logo: "Logo", audio: "Music" };

/** "H1-durbar-hall.mp4" — the name the generated file should be saved as. */
export const expectedName = (id: AssetId) => `${R[id].file}.${EXT[R[id].kind]}`;
export const kindLabel = (id: AssetId) => KIND_LABEL[R[id].kind];
