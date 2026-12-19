import { Suspense } from "react";
import CollectionView, { CollectionFallback } from "@/frontend/components/collection/CollectionView";
import Footer from "@/frontend/components/chrome/Footer";

export const metadata = {
  title: "The Collection",
  description: "Silk sarees from Kanchipuram, Dharmavaram and Mysore, daily handloom wear and bridal lehengas.",
};

export default function Page() {
  return (
    <>
      <Suspense fallback={<CollectionFallback />}>
        <CollectionView />
      </Suspense>
      <Footer />
    </>
  );
}
