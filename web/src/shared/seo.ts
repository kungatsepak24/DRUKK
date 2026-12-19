import { categoryById, typeById, type Product } from "./catalog";

/** the site's public address: SITE_URL in production (e.g. https://druk.example), localhost while building */
export const siteUrl = () => (process.env.SITE_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/+$/, "");

/** schema.org Product data for search engines — only facts the shop states on the page */
export function productJsonLd(p: Product, base: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.blurb,
    sku: p.slug,
    brand: { "@type": "Brand", name: "DRUK" },
    category: `${categoryById(p.category).name} / ${typeById(p.type).label}`,
    color: p.colour || undefined,
    image: (p.photos ?? []).map((ph) => `${base}${ph.src}`),
    url: `${base}/product/${p.slug}`,
    offers: {
      "@type": "Offer",
      priceCurrency: "INR",
      price: p.price.toFixed(2),
      availability: !p.hidden && p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${base}/product/${p.slug}`,
    },
  };
}

/** JSON for a <script> tag: no "</script>" can ever close it early */
export const safeJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
