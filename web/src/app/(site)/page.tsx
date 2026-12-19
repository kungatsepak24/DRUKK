import Opening from "@/frontend/components/home/Opening";
import RoyalFilm from "@/frontend/components/home/RoyalFilm";
import Edit from "@/frontend/components/home/Edit";
import Categories from "@/frontend/components/home/Categories";
import Showcase from "@/frontend/components/home/Showcase";
import Footer from "@/frontend/components/chrome/Footer";

/**
 * The home page: the opening (once per visit), then the film,
 * the Winter edit, the Summer edit, the collections, the DRUK 01 strip.
 */
export default function Home() {
  return (
    <>
      <Opening />
      <main>
        <RoyalFilm />
        <Edit category="winter" title="The Winter Edit" film="V1" filmTitle="Discover Winter" />
        <Edit category="summer" title="The Summer Edit" film="V2" filmTitle="Discover Summer" mirrored />
        <Categories />
        <Showcase />
      </main>
      <Footer />
    </>
  );
}
