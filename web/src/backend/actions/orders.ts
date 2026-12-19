"use server";

import { getDb } from "@/database";
import { getViewer, requireViewer } from "@/backend/auth/session";
import { allow } from "@/backend/rate-limit";
import { run, UserError } from "@/backend/result";
import { cancelOwnOrder, orderForTracking, placeOrder as place } from "@/backend/services/orders";
import { abandonOnlineOrder, attachRazorpayOrder, createRazorpayOrder, expireUnpaid, markPaid, paymentsConfigured, razorpayOrderFor, verifyPaymentSignature } from "@/backend/services/payments";
import { sendMessagesSoon } from "@/backend/messaging/dispatch";
import { paymentInput } from "@/backend/validation";

/**
 * The checkout's "Place order" — signed in or as a guest, cash on delivery or online.
 * The rules live in backend/services/orders.ts and payments.ts. For an online payment the answer
 * carries what the browser needs to open Razorpay's window (never the secret).
 */
export async function placeOrder(input: unknown) {
  return run(async () => {
    const v = await getViewer();
    if (!v && !(await allow("guest-checkout", 8, 60_000))) throw new UserError("Too many tries — please wait a minute.");
    const db = await getDb();
    await expireUnpaid(db).catch(() => {}); // release earlier unpaid orders' stock first
    const r = await place(db, v, input, { online: paymentsConfigured() });
    if (r.paymentMethod !== "online") {
      if (r.fresh) sendMessagesSoon();
      return { number: r.number, guest: !v, payment: null };
    }
    // online: the Razorpay order made for this checkout before (a retry), or a new one
    const earlier = await razorpayOrderFor(db, r.number);
    if (earlier?.status === "cancelled") throw new UserError("This order was released because its payment did not finish in time. Please place it again.");
    if (earlier?.paymentStatus === "paid") return { number: r.number, guest: !v, payment: null };
    let razorpayOrderId = earlier?.id ?? null;
    if (!razorpayOrderId) {
      try {
        razorpayOrderId = await createRazorpayOrder(r.total, r.number);
        await attachRazorpayOrder(db, r.number, razorpayOrderId);
      } catch (e) {
        console.error("[payments] could not start a payment for", r.number, e);
        await abandonOnlineOrder(db, r.number);
        throw new UserError("Online payment could not be started just now. Please try again, or choose cash on delivery.");
      }
    }
    return { number: r.number, guest: !v, payment: { keyId: process.env.RAZORPAY_KEY_ID!, orderId: razorpayOrderId, amount: r.total } };
  });
}

/** Razorpay's window says the payment went through: check its signature, then record it. */
export async function confirmPayment(input: unknown) {
  return run(async () => {
    const d = paymentInput.parse(input);
    if (!verifyPaymentSignature(d.razorpayOrderId, d.razorpayPaymentId, d.signature)) throw new UserError("We could not confirm this payment. If money left your account, please contact us with your order number.");
    const r = await markPaid(await getDb(), d.razorpayOrderId, d.razorpayPaymentId);
    if (r.fresh) sendMessagesSoon();
    return { number: r.number };
  });
}

/** Follow an order without signing in: its number and the phone it was placed with. */
export async function trackOrder(input: unknown) {
  return run(async () => {
    if (!(await allow("track", 10, 60_000))) throw new UserError("Too many tries — please wait a minute.");
    return orderForTracking(await getDb(), input);
  });
}

/** "Cancel this order" on the order page — allowed until we have confirmed it with them. */
export async function cancelMyOrder(number: string) {
  return run(async () => {
    const v = await requireViewer();
    const db = await getDb();
    await cancelOwnOrder(db, v.id, String(number).toUpperCase());
    sendMessagesSoon();
    return true;
  });
}
