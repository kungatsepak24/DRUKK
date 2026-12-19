import type { Metadata } from "next";
import Footer from "@/frontend/components/chrome/Footer";
import CheckoutView from "@/frontend/components/checkout/CheckoutView";
import { paymentsConfigured } from "@/backend/services/payments";

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <>
      <CheckoutView online={paymentsConfigured()} />
      <Footer />
    </>
  );
}
