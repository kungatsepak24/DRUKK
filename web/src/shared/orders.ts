/** How an order's journey is spoken about, everywhere (account, confirmation, back office). */
/** Every state an order can be in, in the order a parcel lives them (the database enum follows this list). */
export const ORDER_STATUSES = ["placed", "confirmed", "packed", "shipped", "out_for_delivery", "delivered", "cancelled", "returned"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: "Order placed",
  confirmed: "Confirmed",
  packed: "Packed with care",
  shipped: "On its way",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};

/** the path a parcel takes, for the progress line */
export const JOURNEY: OrderStatus[] = ["placed", "confirmed", "packed", "shipped", "out_for_delivery", "delivered"];

/**
 * Where an order may go next — the real path of a parcel. The server enforces this; the
 * back office uses it to show only the buttons that make sense.
 */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  placed: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "delivered", "returned"],
  out_for_delivery: ["delivered", "returned"],
  delivered: ["returned"],
  cancelled: [],
  returned: [],
};

/** orders that are still on their way to the customer */
export const IN_PROGRESS: OrderStatus[] = ["placed", "confirmed", "packed", "shipped", "out_for_delivery"];

/** a customer may cancel on their own until we have confirmed the order with them */
export const CUSTOMER_CAN_CANCEL: OrderStatus[] = ["placed"];

export const rupeesFromPaise = (p: number) => `₹${(p / 100).toLocaleString("en-IN")}`;

export const longDate = (iso: string | Date) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
export const shortDateTime = (iso: string | Date) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** "Chrome on Windows" from a user-agent string — enough to recognise one's own devices */
export function deviceName(ua?: string | null) {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "A browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}
