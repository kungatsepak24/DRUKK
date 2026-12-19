import { Suspense } from "react";
import type { Metadata } from "next";
import ResetPassword from "@/frontend/components/account/ResetPassword";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default function Page() {
  return (
    <main className="dr-paper flex min-h-screen items-center justify-center px-6 py-32 text-ink" data-tone="light">
      <div className="w-full max-w-sm">
        <Suspense>
          <ResetPassword />
        </Suspense>
      </div>
    </main>
  );
}
