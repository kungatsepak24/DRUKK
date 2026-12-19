"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import SignIn from "@/frontend/components/account/SignIn";
import { AddressForm, type AddressRow } from "@/frontend/components/account/Forms";
import { Button, Field, Notice, Select } from "@/frontend/components/ui/Form";
import { useSession } from "@/frontend/auth-client";
import { useShop } from "@/frontend/state/shop";
import { useLiveCatalogue, useProductLookup } from "@/frontend/state/live";
import { lineExtras, shippingFor, SHIPPING } from "@/shared/pricing";
import { formatIndianMobile } from "@/shared/phone";
import { INDIAN_STATES } from "@/shared/india";
import { getCheckoutBook } from "@/backend/actions/account";
import { confirmPayment, placeOrder } from "@/backend/actions/orders";
import PieceImage from "@/frontend/components/product/PieceImage";

type Book = { viewer: { name: string; phone: string | null; email: string | null }; addresses: AddressRow[] };
type Payment = { keyId: string; orderId: string; amount: number };
type Guest = { fullName: string; phone: string; email: string; line1: string; line2: string; landmark: string; city: string; state: string; pincode: string };
const NO_GUEST: Guest = { fullName: "", phone: "", email: "", line1: "", line2: "", landmark: "", city: "", state: "", pincode: "" };
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** Razorpay's checkout window — its script is loaded only when someone chooses to pay online */
type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayWindow = { open: () => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayWindow;
  }
}
function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

/**
 * The checkout: who and where to (signed in, or as a guest), how to pay (cash on delivery, or
 * online once Razorpay is set up) — and the bag, priced live. `online` comes from the server.
 */
export default function CheckoutView({ online = false }: { online?: boolean }) {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const bag = useShop((s) => s.bag);
  const replaceAll = useShop((s) => s.replaceAll);
  const live = useLiveCatalogue();
  const find = useProductLookup();
  // the bag is read from this browser's storage after load
  const hydrated = useSyncExternalStore(
    (cb) => useShop.persist.onFinishHydration(cb),
    () => useShop.persist.hasHydrated(),
    () => false,
  );
  const [book, setBook] = useState<Book | null>(null);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [adding, setAdding] = useState<"address" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ msg: string; field?: string } | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [guest, setGuest] = useState<Guest>(NO_GUEST);
  const [pay, setPay] = useState<"cod" | "online">("cod");
  /** an online order made but not yet paid (the window was closed): it can be paid from here */
  const [held, setHeld] = useState<{ number: string; payment: Payment; bag: string } | null>(null);
  /** a guest's order, placed: shown here (a guest has no account page to go to) */
  const [placed, setPlaced] = useState<{ number: string; total: number; paid: boolean } | null>(null);
  // one key per checkout, made at the first "Place order": a double tap or a retry can never place the same order twice
  const key = useRef<string | null>(null);

  const applyBook = useCallback((b: Book, pick?: { address?: string }) => {
    setBook(b);
    setAddressId((cur) => pick?.address ?? cur ?? b.addresses.find((a) => a.isDefault)?.id ?? b.addresses[0]?.id ?? null);
    if (!b.addresses.length) setAdding("address");
  }, []);
  const loadBook = async (pick?: { address?: string }) => {
    const r = await getCheckoutBook();
    if (r.ok) applyBook(r.data as Book, pick);
  };

  const signedIn = !!session?.user;
  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    getCheckoutBook().then((r) => alive && r.ok && applyBook(r.data as Book));
    return () => {
      alive = false;
    };
  }, [signedIn, applyBook]);

  const lines = useMemo(
    () =>
      bag
        .map((b) => ({ b, p: find(b.slug) }))
        .filter((x) => x.p)
        .map(({ b, p }) => {
          const l = live?.[b.slug];
          const price = l?.price ?? p!.price;
          const extra = lineExtras(b);
          const left = l ? (b.size ? (l.sizes?.[b.size] ?? 0) : l.stock) : undefined;
          return { ...b, p: p!, price, extra, soldOut: l ? !l.active || (left ?? 0) < b.qty : false, left };
        }),
    [bag, live, find],
  );
  const subtotal = lines.reduce((s, l) => s + (l.price + l.extra) * l.qty, 0);
  const shipping = shippingFor(subtotal);
  const total = subtotal + shipping;
  const blocked = lines.some((l) => l.soldOut);

  // a checkout belongs to the bag it was made for: change the bag after an unpaid online order and
  // the next "Pay" is a new checkout (the old order is released by itself after 30 minutes)
  const bagKey = useMemo(() => JSON.stringify(bag), [bag]);
  const keyFor = useRef<string | null>(null);
  const heldNow = held && held.bag === bagKey ? held : null;

  const finished = (number: string, paid: boolean) => {
    replaceAll([], useShop.getState().wishlist);
    if (signedIn) router.push(`/account/orders/${number}?placed=1`);
    else {
      setPlaced({ number, total, paid });
      setBusy(false);
      window.scrollTo(0, 0);
    }
  };

  const payOnline = async (number: string, payment: Payment) => {
    setBusy(true);
    if (!(await loadRazorpay()) || !window.Razorpay) {
      setBusy(false);
      setHeld({ number, payment, bag: bagKey });
      return setError({ msg: "The payment window could not open. Check your connection and press Pay now — your order is held for 30 minutes." });
    }
    const who = signedIn ? book?.viewer : { name: guest.fullName, phone: guest.phone, email: guest.email };
    new window.Razorpay({
      key: payment.keyId,
      order_id: payment.orderId,
      amount: payment.amount,
      currency: "INR",
      name: "DRUK",
      description: `Order ${number}`,
      prefill: { name: who?.name ?? "", email: who?.email ?? "", contact: who?.phone ?? "" },
      theme: { color: "#0e0e0c" },
      handler: async (res: RazorpayResponse) => {
        const c = await confirmPayment({ razorpayOrderId: res.razorpay_order_id, razorpayPaymentId: res.razorpay_payment_id, signature: res.razorpay_signature });
        if (c.ok) return finished(number, true);
        setBusy(false);
        setError({ msg: c.error });
      },
      modal: {
        ondismiss: () => {
          setBusy(false);
          setHeld({ number, payment, bag: bagKey });
        },
      },
    }).open();
  };

  const submit = async () => {
    setError(null);
    if (signedIn && !addressId) return setError({ msg: "Please choose where to deliver." });
    setBusy(true);
    if (keyFor.current !== bagKey) key.current = null;
    key.current ??= crypto.randomUUID();
    keyFor.current = bagKey;
    const who = signedIn
      ? { addressId }
      : {
          guest: {
            address: { fullName: guest.fullName, phone: guest.phone, line1: guest.line1, line2: guest.line2 || null, landmark: guest.landmark || null, city: guest.city, state: guest.state, pincode: guest.pincode },
            email: guest.email.trim() || null,
          },
        };
    const r = await placeOrder({ lines: bag, ...who, paymentMethod: pay, note: note || null, idempotencyKey: key.current });
    if (!r.ok) {
      // the server turned this checkout down, so no order exists for this key — the next try is a new checkout
      key.current = null;
      setBusy(false);
      return setError({ msg: r.error, field: r.field });
    }
    if (r.data.payment) return payOnline(r.data.number, r.data.payment);
    finished(r.data.number, false);
  };

  const g = (k: keyof Guest) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setGuest((x) => ({ ...x, [k]: e.target.value }));
  const fe = (k: string) => (error?.field && error.field.split(".").pop() === k ? error.msg : null);
  const guestReady = !!(guest.fullName && guest.phone && guest.line1 && guest.city && guest.state && guest.pincode.length === 6);

  if (!hydrated || isPending) return <main className="dr-room dr-room-umber min-h-screen" data-tone="dark" />;

  if (placed)
    return (
      <main className="dr-room dr-room-umber flex min-h-[80vh] items-center justify-center px-6 py-32 text-center" data-tone="dark">
        <div className="max-w-lg">
          <p className="text-[0.62rem] uppercase tracking-[0.45em] text-gold-light">Thank you</p>
          <h1 className="font-royal mt-4 text-[clamp(2.2rem,5vw,3.8rem)] uppercase leading-[0.95] text-ivory">
            Order <span className="whitespace-nowrap">{placed.number}</span>
          </h1>
          <p className="mt-6 text-[1.05rem] leading-relaxed text-ivory/75">
            {placed.paid ? `Paid ${inr(placed.total)} online.` : `${inr(placed.total)} to pay on delivery.`} We have sent the details to your phone{guest.email ? " and email" : ""}, and will call to confirm before it ships.
          </p>
          <p className="mt-4 text-sm text-ivory/55">Keep your order number — with your phone number it is all you need to follow it.</p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href={`/track?n=${placed.number}`} className="dr-oval text-gold-light hover:bg-gold-light hover:text-noir">
              Track this order
            </Link>
            <Link href="/collection" className="dr-oval text-ivory/80 hover:bg-ivory hover:text-noir">
              Keep shopping
            </Link>
          </div>
        </div>
      </main>
    );

  if (!lines.length && !busy)
    return (
      <main className="dr-room dr-room-umber flex min-h-[80vh] items-center justify-center px-6 text-center" data-tone="dark">
        <div>
          <p className="font-serif text-4xl italic text-ivory/85">Your bag is empty.</p>
          <Link href="/collection" className="dr-oval mt-8 inline-flex text-gold-light hover:bg-gold-light hover:text-noir">
            Enter the collection
          </Link>
        </div>
      </main>
    );

  return (
    <main className="dr-room dr-room-umber min-h-screen px-5 pb-28 pt-32 md:px-[6vw] md:pt-40" data-tone="dark">
      <p className="text-[0.6rem] uppercase tracking-[0.45em] text-gold-light">Checkout</p>
      <h1 className="font-royal mt-4 text-[clamp(2.4rem,5vw,4.4rem)] uppercase italic leading-[0.95] text-ivory">Almost yours</h1>

      <div className="mt-14 grid gap-16 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-16">
          {!session?.user && signingIn ? (
            <section className="max-w-md">
              <Step n="I" title="Sign in" />
              <p className="mt-4 text-sm leading-relaxed text-ivory/60">One code to your mobile and you are in — your bag and saved addresses come with you.</p>
              <div className="mt-2">
                <SignIn tone="dark" heading={false} />
              </div>
              <button onClick={() => setSigningIn(false)} className="dr-link mt-6 text-[0.64rem] uppercase tracking-[0.3em] text-ivory/80">
                ← Check out as a guest instead
              </button>
            </section>
          ) : !session?.user ? (
            <>
              <section>
                <Step n="I" title="Your details" />
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-ivory/60">
                  No account needed. We confirm every order on this mobile number.{" "}
                  <button onClick={() => setSigningIn(true)} className="dr-link text-ivory">
                    I have an account — sign in
                  </button>
                </p>
                <div className="mt-8 grid max-w-3xl gap-x-8 gap-y-7 sm:grid-cols-2" role="group" aria-label="Your details and delivery address">
                  <Field label="Full name" name="name" autoComplete="shipping name" value={guest.fullName} onChange={g("fullName")} error={fe("fullName")} required />
                  <Field label="Mobile" name="tel" type="tel" autoComplete="shipping tel-national" inputMode="tel" prefix="+91" value={guest.phone} onChange={g("phone")} error={fe("phone")} required />
                  <Field className="sm:col-span-2" label="Email (optional — for your receipt)" name="email" type="email" autoComplete="email" value={guest.email} onChange={g("email")} error={fe("email")} />
                  <Field className="sm:col-span-2" label="House, building, street" name="address-line1" autoComplete="shipping address-line1" value={guest.line1} onChange={g("line1")} error={fe("line1")} required />
                  <Field label="Area, colony (optional)" name="address-line2" autoComplete="shipping address-line2" value={guest.line2} onChange={g("line2")} error={fe("line2")} />
                  <Field label="Landmark (optional)" name="landmark" value={guest.landmark} onChange={g("landmark")} error={fe("landmark")} />
                  <Field label="PIN code" name="postal-code" autoComplete="shipping postal-code" inputMode="numeric" maxLength={6} value={guest.pincode} onChange={(e) => setGuest((x) => ({ ...x, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) }))} error={fe("pincode")} required />
                  <Field label="City / town" name="address-level2" autoComplete="shipping address-level2" value={guest.city} onChange={g("city")} error={fe("city")} required />
                  <Select label="State" name="address-level1" autoComplete="shipping address-level1" value={guest.state} onChange={g("state")} error={fe("state")} required className="sm:col-span-2">
                    <option value="" disabled>
                      Choose…
                    </option>
                    {INDIAN_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </div>
              </section>
              <PaymentStep online={online} pay={pay} setPay={setPay} />
              <NoteStep note={note} setNote={setNote} />
            </>
          ) : !book ? (
            <p className="text-ivory/50">Loading your details…</p>
          ) : (
            <>
              <section>
                <Step n="I" title="Deliver to" />
                {adding === "address" ? (
                  <div className="mt-8 max-w-3xl">
                    <AddressForm
                      defaultName={book.viewer.name}
                      defaultPhone={book.viewer.phone}
                      onSaved={async (row) => {
                        setAdding(null);
                        await loadBook({ address: row.id });
                      }}
                      onCancel={book.addresses.length ? () => setAdding(null) : undefined}
                    />
                  </div>
                ) : (
                  <>
                    <div className="mt-8 grid gap-4 md:grid-cols-2" role="radiogroup" aria-label="Delivery address">
                      {book.addresses.map((a) => (
                        <Choice key={a.id} on={addressId === a.id} onClick={() => setAddressId(a.id)}>
                          <p className="text-[0.6rem] uppercase tracking-[0.3em] text-gold-light">{a.label}</p>
                          <p className="font-serif mt-2 text-lg text-ivory">{a.fullName}</p>
                          <p className="mt-1 text-[0.82rem] leading-relaxed text-ivory/60">
                            {a.line1}
                            {a.line2 && `, ${a.line2}`}, {a.city}, {a.state} {a.pincode}
                            <br />
                            {formatIndianMobile(a.phone)}
                          </p>
                        </Choice>
                      ))}
                    </div>
                    <button onClick={() => setAdding("address")} className="dr-link mt-6 text-[0.64rem] uppercase tracking-[0.3em] text-ivory/80">
                      + A new address
                    </button>
                  </>
                )}
              </section>

              <PaymentStep online={online} pay={pay} setPay={setPay} />
              <NoteStep note={note} setNote={setNote} />
            </>
          )}
        </div>

        {/* the bag, priced live */}
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="border border-gold/20 bg-black/25 p-6 md:p-8">
            <p className="text-[0.62rem] uppercase tracking-[0.35em] text-gold-light">Your bag</p>
            <ul className="mt-6 space-y-5">
              {lines.map((l) => (
                <li key={`${l.slug}|${l.size ?? ""}`} className="flex gap-4">
                  <span className="relative block h-20 w-16 shrink-0 overflow-hidden bg-[#e7e3dc]">
                    <PieceImage p={l.p} className="absolute inset-0" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-serif text-lg leading-tight text-ivory">{l.p.name}</p>
                    <p className="mt-1 text-[0.72rem] leading-relaxed text-ivory/50">
                      {[l.size && `Size ${l.size}`, l.giftWrap && "Gift wrap", l.qty > 1 && `× ${l.qty}`].filter(Boolean).join(" · ")}
                    </p>
                    {l.soldOut && <p className="mt-1 text-[0.75rem] text-[#f2a7ae]">{l.left ? `Only ${l.left} left` : "Sold out"} — please change your bag.</p>}
                  </div>
                  <p className="text-sm text-gold-light">{inr((l.price + l.extra) * l.qty)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-8 space-y-2 border-t border-ivory/10 pt-5 text-sm">
              <div className="flex justify-between">
                <dt className="text-ivory/55">Pieces</dt>
                <dd className="text-ivory/85">{inr(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ivory/55">Shipping</dt>
                <dd className="text-ivory/85">{shipping ? inr(shipping) : "Free"}</dd>
              </div>
              {shipping > 0 && <p className="text-[0.72rem] text-ivory/45">Add {inr(SHIPPING.freeAbove - subtotal)} more for free shipping.</p>}
              <div className="flex justify-between border-t border-ivory/15 pt-4 text-lg">
                <dt className="text-ivory">{pay === "online" ? "To pay now" : "To pay on delivery"}</dt>
                <dd className="text-gold-light">{inr(total)}</dd>
              </div>
            </dl>
            {error && (
              <div className="mt-6">
                <Notice>{error.msg}</Notice>
              </div>
            )}
            {heldNow ? (
              <>
                <div className="mt-6">
                  <Notice kind="info">Payment not finished. Order {heldNow.number} is held for you for 30 minutes.</Notice>
                </div>
                <Button className="mt-6 w-full" busy={busy} onClick={() => payOnline(heldNow.number, heldNow.payment)}>
                  Pay now · {inr(total)}
                </Button>
              </>
            ) : (
              <Button
                className="mt-8 w-full"
                busy={busy}
                disabled={blocked || (signedIn ? !book || !addressId || adding !== null : signingIn || !guestReady)}
                onClick={submit}
              >
                {pay === "online" ? "Pay" : "Place order"} · {inr(total)}
              </Button>
            )}
            <p className="mt-4 text-center text-[0.7rem] leading-relaxed text-ivory/45">
              {pay === "online" ? "Payments are handled securely by Razorpay — we never see your card or UPI details. " : "We confirm every order by phone before it leaves. "}
              Unworn pieces with their tags can be returned within 7 days.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}

function Step({ n, title, optional }: { n: string; title: string; optional?: boolean }) {
  return (
    <h2 className="flex items-baseline gap-4 border-b border-ivory/10 pb-4">
      <span className="text-[0.72rem] font-semibold tracking-[0.2em] text-gold">{n}</span>
      <span className="font-serif text-2xl text-ivory md:text-3xl">{title}</span>
      {optional && <span className="text-[0.6rem] uppercase tracking-[0.3em] text-ivory/40">optional</span>}
    </h2>
  );
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className={`relative border p-5 text-left transition duration-500 ${on ? "border-gold-light bg-gold/10" : "border-ivory/15 hover:border-ivory/40"}`}>
      <span className={`absolute right-4 top-4 h-3.5 w-3.5 rounded-full border ${on ? "border-gold-light bg-gold-light" : "border-ivory/30"}`} aria-hidden />
      {children}
    </button>
  );
}

function PaymentStep({ online, pay, setPay }: { online: boolean; pay: "cod" | "online"; setPay: (p: "cod" | "online") => void }) {
  return (
    <section>
      <Step n="II" title="Payment" />
      <div className="mt-8 grid gap-4 md:grid-cols-2" role="radiogroup" aria-label="Payment">
        <Choice on={pay === "cod"} onClick={() => setPay("cod")}>
          <p className="font-serif text-lg text-ivory">Cash on delivery</p>
          <p className="mt-1 text-[0.8rem] text-ivory/55">Pay when it arrives — cash or UPI to the courier. No extra charge.</p>
        </Choice>
        {online ? (
          <Choice on={pay === "online"} onClick={() => setPay("online")}>
            <p className="font-serif text-lg text-ivory">Pay online</p>
            <p className="mt-1 text-[0.8rem] text-ivory/55">UPI, cards and net banking, through Razorpay.</p>
          </Choice>
        ) : (
          <div className="border border-ivory/10 p-5 opacity-50">
            <p className="font-serif text-lg text-ivory">Pay online</p>
            <p className="mt-1 text-[0.8rem] text-ivory/55">UPI, cards and net banking — coming soon.</p>
          </div>
        )}
      </div>
    </section>
  );
}

function NoteStep({ note, setNote }: { note: string; setNote: (n: string) => void }) {
  return (
    <section>
      <Step n="III" title="A note for us" optional />
      <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} rows={3} placeholder="A gift message, a date it must arrive by, a time to call…" className="mt-6 w-full max-w-2xl resize-none border border-ivory/15 bg-black/20 p-4 text-[0.95rem] text-ivory outline-none placeholder:text-ivory/30 focus:border-gold" />
    </section>
  );
}
