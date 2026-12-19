/**
 * The DRUK marks — set in type until the dragon emblem is drawn (see plan/01-logo-design-brief.md).
 * Each is an SVG, so it scales by its height class (h-…) like the artwork it stands in for, and is
 * drawn in the current text colour (`foil` draws it in the brand's gold, as in the intro film).
 * `textLength` keeps every mark exactly the same width whatever font has loaded.
 */

const DISPLAY = { fontFamily: "var(--font-archivo), system-ui, sans-serif", fontStretch: "125%", fontWeight: 900 } as const;
const TIBETAN = { fontFamily: "var(--font-tibetan), serif", fontWeight: 500 } as const;

/** The stacked mark: DRUK above འབྲུག. Stands where the crest stood (hero, footer, curtain). */
export function Crest({ className = "h-24", foil }: { className?: string; tone?: "dark" | "light"; foil?: boolean }) {
  return (
    <svg viewBox="0 0 220 118" className={`inline-block w-auto ${foil ? "text-gold" : ""} ${className}`} role="img" aria-label="DRUK">
      <text x="110" y="62" textAnchor="middle" textLength="208" lengthAdjust="spacingAndGlyphs" fontSize="64" fill="currentColor" style={DISPLAY}>
        DRUK
      </text>
      <text x="110" y="108" textAnchor="middle" fontSize="30" fill="currentColor" opacity="0.8" style={TIBETAN} lang="bo">
        འབྲུག
      </text>
    </svg>
  );
}

/** DRUK in one line — the header and anywhere the name should read as a word. */
export function TypeWordmark({ className = "", size = "md" }: { className?: string; size?: "sm" | "md" | "lg" }) {
  return <Wordmark className={className} size={size} />;
}

const WORD_H = { sm: "h-4", md: "h-[1.05rem] md:h-[1.3rem]", lg: "h-[clamp(2rem,4.6vw,3.8rem)]" } as const;

export function Wordmark({ className = "", size = "md", foil }: { className?: string; size?: "sm" | "md" | "lg"; foil?: boolean }) {
  return (
    <svg viewBox="0 0 200 40" className={`inline-block w-auto ${WORD_H[size]} ${foil ? "text-gold" : ""} ${className}`} role="img" aria-label="DRUK">
      <text x="100" y="35" textAnchor="middle" textLength="196" lengthAdjust="spacingAndGlyphs" fontSize="44" fill="currentColor" style={DISPLAY}>
        DRUK
      </text>
    </svg>
  );
}

/** The whole mark. */
export function Lockup({ className = "h-40", foil }: { className?: string; foil?: boolean }) {
  return <Crest className={className} foil={foil} />;
}
