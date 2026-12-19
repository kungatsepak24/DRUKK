/**
 * The shop's price rules, in one place for the bag, the checkout and the server.
 * The server always recomputes totals from the database — what the browser shows is a preview.
 */
export const SHIPPING = { flat: 250, freeAbove: 4000 } as const;
export const GIFT_WRAP_PRICE = 149;

export type LineChoice = { giftWrap?: boolean };

/** ₹ added to one piece by its options */
export const lineExtras = (o: LineChoice) => (o.giftWrap ? GIFT_WRAP_PRICE : 0);

/** ₹ shipping for a bag worth `subtotal` rupees */
export const shippingFor = (subtotal: number) => (subtotal <= 0 || subtotal >= SHIPPING.freeAbove ? 0 : SHIPPING.flat);

export const paise = (rupees: number) => Math.round(rupees * 100);
export const rupees = (p: number) => p / 100;
