import type { MetadataRoute } from "next";
import { CATEGORIES, PRODUCTS } from "@/shared/catalog";
import { siteUrl } from "@/shared/seo";

/** Every public page: home, the collections and each piece on sale (pieces held for review are left out). */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/collection`, changeFrequency: "weekly", priority: 0.9 },
    ...CATEGORIES.map((c) => ({ url: `${base}/collection?category=${c.id}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...PRODUCTS.filter((p) => !p.hidden).map((p) => ({ url: `${base}/product/${p.slug}`, changeFrequency: "weekly" as const, priority: 0.7, images: p.photos?.map((ph) => `${base}${ph.src}`) })),
  ];
}
