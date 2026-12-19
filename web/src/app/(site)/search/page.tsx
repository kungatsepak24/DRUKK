import { Suspense } from "react";
import SearchView from "@/frontend/components/search/SearchView";
import Footer from "@/frontend/components/chrome/Footer";

export const metadata = { title: "Search", robots: { index: false, follow: true } };

export default function Page() {
  return (
    <>
      <Suspense fallback={<main className="dr-room dr-room-umber min-h-screen" data-tone="dark" />}>
        <SearchView />
      </Suspense>
      <Footer />
    </>
  );
}
