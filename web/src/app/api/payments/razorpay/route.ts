import { getDb } from "@/database";
import { markPaid, verifyWebhookSignature } from "@/backend/services/payments";
import { sendMessagesSoon } from "@/backend/messaging/dispatch";

/**
 * Razorpay's webhook: payments that finish after the customer closed the window still reach the
 * order. Set its URL to https://your-domain/api/payments/razorpay in the Razorpay dashboard,
 * events "payment.captured" and "order.paid", with RAZORPAY_WEBHOOK_SECRET as its secret.
 */
export async function POST(req: Request) {
  const body = await req.text();
  if (!verifyWebhookSignature(body, req.headers.get("x-razorpay-signature") ?? "")) return new Response("bad signature", { status: 400 });
  let event: { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string } } } };
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("bad body", { status: 400 });
  }
  const pay = event.payload?.payment?.entity;
  if ((event.event === "payment.captured" || event.event === "order.paid") && pay?.id && pay.order_id) {
    try {
      const r = await markPaid(await getDb(), pay.order_id, pay.id);
      if (r.fresh) sendMessagesSoon();
    } catch (e) {
      // not one of ours (another integration on the same account): acknowledge, so Razorpay stops retrying
      console.warn("[payments] webhook for an unknown order", pay.order_id, e instanceof Error ? e.message : e);
    }
  }
  return Response.json({ ok: true });
}
