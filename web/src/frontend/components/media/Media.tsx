"use client";

import { useEffect, useRef } from "react";
import { assetFile, assetMeta, expectedName, kindLabel, type AssetId } from "@/shared/assets";

type Tone = "dark" | "light";
type Align = "center" | "bottom-left" | "top-left" | "bottom-right";

/** keep "relative" only when the caller hasn't positioned the box itself */
const pos = (cls: string) => (/(^|\s)(absolute|fixed|sticky)(\s|$)/.test(cls) ? "" : "relative");

const ALIGN: Record<Align, string> = {
  center: "inset-0 items-center justify-center text-center",
  "bottom-left": "bottom-[6cqw] left-[6cqw] items-start text-left",
  "top-left": "top-[max(6cqw,7rem)] left-[max(4cqw,1.5rem)] items-start text-left",
  "bottom-right": "bottom-[6cqw] right-[6cqw] items-end text-right",
};

/**
 * The labelled stand-in shown until a generated file arrives. It is drawn like an
 * architect's frame — fine hairlines, a diagonal cross, the file name to drop in —
 * so the layout reads as finished design rather than a hole.
 */
export function Placeholder({
  id,
  tone = "dark",
  className = "",
  tint,
  align = "center",
  round = false,
}: {
  id: AssetId;
  tone?: Tone;
  className?: string;
  /** a background colour hint, e.g. the colour of the silk that will be here */
  tint?: string;
  align?: Align;
  round?: boolean;
}) {
  const meta = assetMeta(id);
  const dark = tone === "dark";
  const line = dark ? "rgba(201,164,92,0.22)" : "rgba(23,18,14,0.12)";
  return (
    <div
      className={`@container ${pos(className)} overflow-hidden ${round ? "rounded-full" : ""} ${className}`}
      style={{ background: tint ?? (dark ? "linear-gradient(160deg,#16120d,#0d0b08 60%,#14100b)" : "linear-gradient(160deg,#efece6,#e6e2da)") }}
      role="img"
      aria-label={`${kindLabel(id)} placeholder: ${meta.label}`}
      data-placeholder={id}
    >
      {/* a slow sheen so the frame feels alive */}
      <div className="dr-sheen pointer-events-none absolute inset-0" />
      <svg className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden>
        <line x1="0" y1="0" x2="100" y2="100" stroke={line} vectorEffect="non-scaling-stroke" strokeWidth="1" />
        <line x1="100" y1="0" x2="0" y2="100" stroke={line} vectorEffect="non-scaling-stroke" strokeWidth="1" />
      </svg>
      <div className={`pointer-events-none absolute inset-[clamp(5px,3cqw,14px)] border ${round ? "rounded-full" : ""}`} style={{ borderColor: line }} />
      <div
        className={`absolute flex flex-col gap-[0.5em] ${ALIGN[align]}`}
        style={{ fontSize: "clamp(8px, 3.4cqw, 13px)" }}
      >
        <span
          className="rounded-full px-[0.9em] py-[0.25em] uppercase tracking-[0.3em]"
          style={{ fontSize: "0.85em", background: dark ? "rgba(201,164,92,0.14)" : "rgba(74,14,28,0.08)", color: dark ? "#d9bd7f" : "#4a0e1c" }}
        >
          {kindLabel(id)} · {id}
        </span>
        <span className="font-sans tracking-[0.08em]" style={{ color: dark ? "rgba(246,241,231,0.78)" : "rgba(23,18,14,0.7)" }}>
          {expectedName(id)}
        </span>
        <span className="font-serif italic" style={{ fontSize: "1.25em", color: dark ? "rgba(246,241,231,0.45)" : "rgba(23,18,14,0.45)" }}>
          {meta.label} · {meta.ratio.replace("/", ":")}
        </span>
      </div>
    </div>
  );
}

/** Plays a video only while it is on screen. */
export function useInViewPlayback(ref: React.RefObject<HTMLVideoElement | null>, enabled = true) {
  useEffect(() => {
    const v = ref.current;
    if (!v || !enabled) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) v.play().catch(() => {});
        else v.pause();
      },
      { threshold: 0.05 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [ref, enabled]);
}

function Video({ src, poster, className, loop, onEnded }: { src: string; poster?: string; className: string; loop: boolean; onEnded?: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useInViewPlayback(ref);
  return <video ref={ref} src={src} poster={poster} className={className} muted loop={loop} playsInline preload="metadata" onEnded={onEnded} />;
}

/**
 * A generated asset by ID: the real file when it exists, its labelled placeholder until then.
 * `className` sizes the box; the media fills it.
 */
export default function Media({
  id,
  className = "",
  tone = "dark",
  fit = "cover",
  alt,
  tint,
  loop = true,
  round = false,
  align,
  onEnded,
  priority,
}: {
  id: AssetId;
  className?: string;
  tone?: Tone;
  fit?: "cover" | "contain";
  alt?: string;
  tint?: string;
  loop?: boolean;
  round?: boolean;
  align?: Align;
  onEnded?: () => void;
  priority?: boolean;
}) {
  const file = assetFile(id);
  if (!file) return <Placeholder id={id} tone={tone} className={className} tint={tint} round={round} align={align} />;
  const fill = `h-full w-full ${fit === "cover" ? "object-cover" : "object-contain"} ${round ? "rounded-full" : ""}`;
  if (file.kind === "video")
    return (
      <div className={`${pos(className)} overflow-hidden ${round ? "rounded-full" : ""} ${className}`}>
        <Video src={file.src} poster={file.poster} className={fill} loop={loop} onEnded={onEnded} />
      </div>
    );
  return (
    <div className={`${pos(className)} overflow-hidden ${round ? "rounded-full" : ""} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={file.src} alt={alt ?? assetMeta(id).label} className={fill} loading={priority ? "eager" : "lazy"} decoding="async" draggable={false} />
    </div>
  );
}
