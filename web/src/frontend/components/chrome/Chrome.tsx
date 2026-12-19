"use client";

import Header from "./Header";
import BagDrawer from "./BagDrawer";
import Curtain from "./Curtain";
import Sound from "./Sound";
import CartSync from "@/frontend/components/account/CartSync";

/** Everything that frames every page. */
export default function Chrome() {
  return (
    <>
      <Header />
      <BagDrawer />
      <Sound />
      <Curtain />
      <CartSync />
    </>
  );
}
