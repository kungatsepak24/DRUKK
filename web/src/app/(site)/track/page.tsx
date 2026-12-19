import { Suspense } from "react";
import TrackView from "@/frontend/components/track/TrackView";
import Footer from "@/frontend/components/chrome/Footer";

export const metadata = { title: "Track your order", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <>
      <Suspense fallback={<main className="dr-room dr-room-umber min-h-screen" data-tone="dark" />}>
        <TrackView />
      </Suspense>
      <Footer />
    </>
  );
}
