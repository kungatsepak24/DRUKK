import { Suspense } from "react";
import Chrome from "@/frontend/components/chrome/Chrome";

/**
 * The shop: every page with the header, bag, curtain and the rest of the chrome.
 */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* the header and bag read the address; on dynamic pages they stream in instead of holding the page */}
      <Suspense fallback={null}>
        <Chrome />
      </Suspense>
      {children}
    </>
  );
}
