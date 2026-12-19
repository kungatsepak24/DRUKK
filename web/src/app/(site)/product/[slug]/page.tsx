import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { kindLine, type Product as Piece } from "@/shared/catalog";
import { getDb } from "@/database";
import { findProduct } from "@/backend/services/products";
import ProductView from "@/frontend/components/product/ProductView";
import { productJsonLd, safeJson, siteUrl } from "@/shared/seo";
import Footer from "@/frontend/components/chrome/Footer";

/**
 * Every product page is read from the database when it is asked for, so a change in the back
 * office (new words, new photos, a deleted piece) shows at once. A switched-off piece keeps its
 * page (as "sold out"); a deleted one is gone.
 */
async function lookUp(slug: string): Promise<Piece | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  await connection();
  return findProduct(await getDb(), slug);
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await lookUp(slug);
  if (!p) return {};
  return { title: `${p.name} — ${kindLine(p)}`, description: p.blurb, ...(p.photos?.[0] && { openGraph: { images: [p.photos[0].src] } }) };
}

async function Product({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await lookUp(slug);
  if (!p) notFound();
  return (
    <>
      {/* what search engines read: name, price, availability */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(productJsonLd(p, siteUrl())) }} />
      <ProductView product={p} />
    </>
  );
}

export default function ProductPage({ params }: PageProps<"/product/[slug]">) {
  // URL data is read inside Suspense so every product link shares one instant shell;
  // the page curtain covers the moment it streams in.
  return (
    <>
      <Suspense fallback={<div className="dr-room dr-room-umber min-h-screen" />}>
        <Product params={params} />
      </Suspense>
      <Footer />
    </>
  );
}
