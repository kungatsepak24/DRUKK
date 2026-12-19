import WishlistView from "@/frontend/components/wishlist/WishlistView";
import Footer from "@/frontend/components/chrome/Footer";

export const metadata = { title: "Wishlist" };

export default function Page() {
  return (
    <>
      <WishlistView />
      <Footer />
    </>
  );
}
