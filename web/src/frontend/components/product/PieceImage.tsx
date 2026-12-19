"use client";

import Media from "@/frontend/components/media/Media";
import type { Product } from "@/shared/catalog";

/**
 * A piece's photograph, whichever kind it has: a launch piece's generated photo (Media), or
 * the first photo uploaded for an added piece. `large` picks the full-size upload (product
 * page); lists and tiles get the small one.
 */
export default function PieceImage({ p, className = "", large = false, priority = false, index = 0 }: { p: Product; className?: string; large?: boolean; priority?: boolean; index?: number }) {
  if (p.image) return <Media id={p.image} className={className} tone="light" priority={priority} />;
  const ph = p.photos?.[index] ?? p.photos?.[0];
  if (!ph) return <div className={`bg-[#e7e3dc] ${className}`} aria-hidden />;
  return (
    // uploads are already sized and compressed when they are saved (backend/storage/photos.ts)
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={large ? ph.src : ph.thumb}
      alt={p.name}
      width={ph.w}
      height={ph.h}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={`object-cover ${/(^|\s)absolute(\s|$)/.test(className) ? "h-full w-full" : ""} ${className}`}
    />
  );
}
