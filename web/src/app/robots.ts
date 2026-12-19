import type { MetadataRoute } from "next";
import { siteUrl } from "@/shared/seo";

/** What search engines may visit: the shop, never the private rooms. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/account", "/checkout", "/api/", "/dev/", "/search", "/track"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
