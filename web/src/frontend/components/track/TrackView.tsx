"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, Field, Notice } from "@/frontend/components/ui/Form";
import { useCurtain } from "@/frontend/components/chrome/Curtain";
import { trackOrder } from "@/backend/actions/orders";
import { JOURNEY, STATUS_LABEL, longDate, rupeesFromPaise, type OrderStatus } from "@/shared/orders";

type Found = {
  number: string;
  status: OrderStatus;
  paymentMethod: string;
  paymentStatus: string;
  totalPaise: number;
  city: string;
  trackingUrl: string | null;
  placedAt: string;
  items: { name: string; qty: number; size: string | null; slug: string }[];
  steps: { status: OrderStatus; at: string }[];
};

/** Follow an order without an account: its number (from the SMS link, or typed) and the phone it was placed with. */
export default function TrackView() {
  const params = useSearchParams();
  const release = useCurtain((s) => s.release);
  const [number, setNumber] = useState(params.get("n") ?? "");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);

  useEffect(() => release(), [release]);

  const look = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await trackOrder({ number, phone });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setFound(r.data as Found);
  };

  const stopped = found && (found.status === "cancelled" || found.status === "returned");
  const at = found ? JOURNEY.indexOf(found.status) : -1;
  const when = (s: OrderStatus) => found?.steps.findLast((x) => x.status === s)?.at;

  return (
    <main className="dr-room dr-room-umber min-h-screen px-5 pb-28 pt-32 md:px-[6vw] md:pt-40" data-tone="dark">
      <p className="text-[0.6rem] uppercase tracking-[0.45em] text-gold-light">Your order</p>
      <h1 className="font-royal mt-4 text-[clamp(2.2rem,5vw,4rem)] uppercase leading-[0.95] text-ivory">{found ? found.number : "Track an order"}</h1>

      {!found ? (
        <form onSubmit={look} className="mt-12 grid max-w-xl gap-7">
          <p className="text-sm leading-relaxed text-ivory/60">Your order number is in the SMS and email we sent. Use the mobile number you ordered with.</p>
          <Field label="Order number" value={number} onChange={(e) => setNumber(e.target.value.toUpperCase().slice(0, 12))} placeholder="DR-10001" autoComplete="off" required />
          <Field label="Mobile" type="tel" inputMode="tel" prefix="+91" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value.slice(0, 16))} required />
          {error && <Notice>{error}</Notice>}
          <Button busy={busy} type="submit">
            Find my order
          </Button>
          <p className="text-[0.75rem] text-ivory/45">
            Have an account?{" "}
            <Link href="/account" className="dr-link text-ivory/80">
              Sign in to see all your orders
            </Link>
          </p>
        </form>
      ) : (
        <div className="mt-12 grid gap-14 lg:grid-cols-[1.3fr_1fr]">
          <section aria-label="Progress">
            <p className="text-sm text-ivory/60">
              Placed {longDate(found.placedAt)} · to {found.city} · {rupeesFromPaise(found.totalPaise)}{" "}
              {found.paymentMethod === "online" ? (found.paymentStatus === "paid" ? "· paid online" : "· waiting for payment") : found.paymentStatus === "paid" ? "· paid" : "· cash on delivery"}
            </p>
            {stopped ? (
              <p className="mt-8 text-2xl text-ivory">{STATUS_LABEL[found.status]}</p>
            ) : (
              <ol className="mt-8 space-y-0">
                {JOURNEY.map((s, k) => (
                  <li key={s} className="flex gap-5">
                    <span className="flex flex-col items-center">
                      <span className={`mt-1 h-3 w-3 rounded-full border ${k <= at ? "border-gold-light bg-gold-light" : "border-ivory/30"}`} />
                      {k < JOURNEY.length - 1 && <span className={`w-px flex-1 ${k < at ? "bg-gold-light/60" : "bg-ivory/15"}`} />}
                    </span>
                    <span className="pb-7">
                      <span className={`block ${k <= at ? "text-ivory" : "text-ivory/40"}`}>{STATUS_LABEL[s]}</span>
                      {when(s) && <span className="text-[0.75rem] text-ivory/45">{longDate(when(s)!)}</span>}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {found.trackingUrl && (
              <a href={found.trackingUrl} target="_blank" rel="noreferrer" className="dr-oval mt-4 inline-flex text-gold-light hover:bg-gold-light hover:text-noir">
                Follow the parcel ↗
              </a>
            )}
          </section>
          <aside>
            <p className="text-[0.62rem] uppercase tracking-[0.35em] text-gold-light">Pieces</p>
            <ul className="mt-5 divide-y divide-ivory/10 border-y border-ivory/10">
              {found.items.map((i) => (
                <li key={`${i.slug}|${i.size}`} className="flex justify-between gap-4 py-4 text-sm">
                  <Link href={`/product/${i.slug}`} className="dr-link-in text-ivory">
                    {i.name}
                  </Link>
                  <span className="shrink-0 text-ivory/55">
                    {[i.size && `Size ${i.size}`, i.qty > 1 && `× ${i.qty}`].filter(Boolean).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
            <button onClick={() => setFound(null)} className="dr-link mt-8 text-[0.64rem] uppercase tracking-[0.3em] text-ivory/70">
              Track another order
            </button>
          </aside>
        </div>
      )}
    </main>
  );
}
