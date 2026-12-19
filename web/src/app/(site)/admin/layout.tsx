import { Suspense } from "react";
import type { Metadata } from "next";
import SignIn from "@/frontend/components/account/SignIn";
import AdminNav from "@/frontend/components/admin/AdminNav";
import { getViewer } from "@/backend/auth/session";

export const metadata: Metadata = { title: { default: "Back office", template: "%s · Back office" }, robots: { index: false, follow: false } };

/** The back office: staff only, checked on the server for every request. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<main className="dr-room dr-room-umber min-h-screen" data-tone="dark" />}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const v = await getViewer();
  if (!v || !v.isStaff)
    return (
      <main className="dr-room dr-room-umber flex min-h-screen items-center justify-center px-6 py-32" data-tone="dark">
        <div className="w-full max-w-sm">
          <p className="text-[0.6rem] uppercase tracking-[0.45em] text-gold-light">Back office</p>
          {v ? (
            <p className="font-serif mt-6 text-3xl text-ivory">This area is for DRUK staff only.</p>
          ) : (
            <>
              <p className="font-serif mt-6 text-3xl text-ivory">Staff sign-in</p>
              <SignIn tone="dark" heading={false} />
            </>
          )}
        </div>
      </main>
    );
  return (
    <main className="dr-room dr-room-umber min-h-screen px-5 pb-28 pt-28 md:px-[5vw] md:pt-32" data-tone="dark">
      <AdminNav name={v.name} />
      <div className="mt-10">{children}</div>
    </main>
  );
}
