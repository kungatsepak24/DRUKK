"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin", "Overview"],
  ["/admin/orders", "Orders"],
  ["/admin/products", "Products"],
  ["/admin/customers", "Customers"],
  ["/admin/activity", "Activity"],
] as const;

export default function AdminNav({ name }: { name: string }) {
  const path = usePathname();
  return (
    <header>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h1 className="font-royal text-[clamp(2rem,4vw,3.4rem)] uppercase italic leading-none text-ivory">Back office</h1>
        <p className="text-[0.62rem] uppercase tracking-[0.3em] text-ivory/50">Signed in as {name || "staff"}</p>
      </div>
      <nav className="mt-8 flex gap-6 overflow-x-auto border-b border-ivory/10 [scrollbar-width:none]">
        {LINKS.map(([href, label]) => {
          const on = href === "/admin" ? path === "/admin" : path.startsWith(href);
          return (
            <Link key={href} href={href} className={`-mb-px shrink-0 border-b-2 pb-4 text-[0.66rem] uppercase tracking-[0.28em] ${on ? "border-gold-light text-gold-light" : "border-transparent text-ivory/50 hover:text-ivory"}`}>
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
