import type { Metadata, Viewport } from "next";
import { Archivo, Inter, Instrument_Serif, Noto_Serif_Tibetan } from "next/font/google";
import "@/frontend/styles/globals.css";
import Providers from "@/frontend/providers/Providers";
import { OPENING_GATE_SCRIPT } from "@/shared/opening";
import { siteUrl } from "@/shared/seo";

/*
 * DRUK's type (see plan/03-master-plan.md, "Typography"):
 *  - Archivo — the display face, used at its widest (width axis) and heaviest for headlines
 *  - Inter — reading and interface text
 *  - Instrument Serif — the editorial voice: story quotes and pull lines
 *  - Noto Serif Tibetan — འབྲུག and, later, the Tibetan site (loaded only when it is on the page)
 */
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const instrument = Instrument_Serif({ variable: "--font-instrument", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });
const tibetan = Noto_Serif_Tibetan({ variable: "--font-tibetan", subsets: ["tibetan"], preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "DRUK — Rooted in Culture. Made for Now.",
    template: "%s · DRUK",
  },
  description:
    "DRUK takes its name from the Thunder Dragon. Contemporary streetwear, premium minimal design and inspiration from the Himalayan world.",
};

export const viewport: Viewport = {
  themeColor: "#0e0e0c",
};

/** The frame around every page: fonts, providers. The shop's chrome lives in app/(site)/layout.tsx. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  const fonts = [archivo, inter, instrument, tibetan].map((f) => f.variable).join(" ");
  return (
    <html lang="en" data-lang="en" className={fonts} suppressHydrationWarning>
      <head>
        {/* browser extensions (popup blockers and the like) often slip their own script in here; that is not ours to report */}
        <script dangerouslySetInnerHTML={{ __html: OPENING_GATE_SCRIPT }} suppressHydrationWarning />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
