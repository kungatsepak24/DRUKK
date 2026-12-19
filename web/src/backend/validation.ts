import "server-only";
import { z } from "zod";
import { INDIAN_STATES } from "@/shared/india";
import { normalizeIndianMobile } from "@/shared/phone";
import { COLOURS, TYPES } from "@/shared/catalog";
import { ORDER_STATUSES } from "@/shared/orders";

/** Everything the browser sends is checked here before it touches the database. */

const text = (min: number, max: number, what: string) =>
  z
    .string()
    .trim()
    .min(min, { error: `Please enter ${what}.` })
    .max(max, { error: `${what[0].toUpperCase()}${what.slice(1)} is too long.` });

export const mobile = z.string().transform((v, ctx) => {
  const n = normalizeIndianMobile(v);
  if (!n) {
    ctx.addIssue({ code: "custom", message: "Please enter a 10-digit Indian mobile number." });
    return z.NEVER;
  }
  return n;
});

export const addressInput = z.object({
  label: z.string().trim().max(20).default("Home"),
  fullName: text(2, 80, "the full name"),
  phone: mobile,
  line1: text(3, 120, "the house and street"),
  line2: z.string().trim().max(120).optional().nullable(),
  landmark: z.string().trim().max(80).optional().nullable(),
  city: text(2, 60, "the city"),
  state: z.enum(INDIAN_STATES, { error: "Please choose the state." }),
  pincode: z
    .string()
    .trim()
    .regex(/^[1-9][0-9]{5}$/, { error: "A PIN code has 6 digits and does not start with 0." }),
  isDefault: z.boolean().default(false),
});
export type AddressInput = z.infer<typeof addressInput>;

/** a piece's address (rajmahal-emerald); whether it exists is checked against the database */
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: "Unknown piece." }).max(80);
export const bagLine = z.object({
  slug,
  qty: z.number().int().min(1).max(10),
  size: z.string().max(30).optional(),
  giftWrap: z.boolean().default(false),
});
export const bagInput = z.array(bagLine).max(30);
export const wishlistInput = z.array(slug).max(100);

/** a guest's details at checkout: where to deliver (with the phone we confirm on) and an optional email */
export const guestInput = z.object({
  address: addressInput.omit({ label: true, isDefault: true }),
  email: z.email({ error: "Please enter a valid email address." }).max(120).transform((e) => e.toLowerCase()).optional().nullable(),
});

export const checkoutInput = z.object({
  lines: bagInput.min(1, { error: "Your bag is empty." }),
  /** a saved address — signed-in customers */
  addressId: z.uuid({ error: "Please choose where to deliver." }).optional(),
  /** typed in — guests */
  guest: guestInput.optional(),
  paymentMethod: z.enum(["cod", "online"]).default("cod"),
  note: z.string().trim().max(500).optional().nullable(),
  idempotencyKey: z.string().min(8).max(80),
});

/** what Razorpay hands back after a payment, to be checked against our secret */
export const paymentInput = z.object({
  razorpayOrderId: z.string().regex(/^order_[A-Za-z0-9]{6,40}$/),
  razorpayPaymentId: z.string().regex(/^pay_[A-Za-z0-9]{6,40}$/),
  signature: z.string().regex(/^[a-f0-9]{64}$/),
});

/** a guest looking up an order: its number and the phone it was placed with */
export const trackInput = z.object({
  number: z.string().trim().toUpperCase().regex(/^DR-\d{5,8}$/, { error: "Order numbers look like DR-10001." }),
  phone: mobile,
});

export const profileInput = z.object({ name: text(2, 60, "your name") });
export const emailPasswordInput = z.object({
  email: z.email({ error: "Please enter a valid email address." }).max(120).transform((e) => e.toLowerCase()),
  password: z.string().min(8, { error: "Use at least 8 characters." }).max(128),
});

/** a staff member moves an order on */
export const statusInput = z.object({
  number: z.string().min(3).max(20),
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(300).optional(),
  trackingUrl: z.url({ error: "The tracking link should start with https://" }).max(300).optional().or(z.literal("")),
});

export const newsletterInput = z.object({
  email: z.email({ error: "Please enter a valid email address." }).max(120).transform((e) => e.toLowerCase()),
  /** a field real people never see or fill; bots usually do */
  company: z.string().max(200).optional(),
});

/* ───────────── a piece added in the back office ───────────── */

const ids = <T extends { id: string }>(list: T[]) => list.map((x) => x.id) as [T["id"], ...T["id"][]];
/** only photos this site stored itself (backend/storage/photos.ts) */
const photo = z.object({
  src: z.string().regex(/^\/uploads\/[a-f0-9-]{36}\.webp$/),
  thumb: z.string().regex(/^\/uploads\/[a-f0-9-]{36}-sm\.webp$/),
  w: z.number().int().positive().max(20_000),
  h: z.number().int().positive().max(20_000),
});
const line = z.string().trim().min(1).max(120);

export const productInput = z.object({
  /** set when changing a piece that already exists */
  slug: slug.optional(),
  name: z.string().trim().min(2, { error: "Please give the piece a name." }).max(60, { error: "Keep the name under 60 letters." }),
  category: z.enum(["winter", "summer"], { error: "Choose Winter or Summer." }),
  type: z.enum(ids(TYPES), { error: "Choose what kind of piece it is." }),
  price: z.number({ error: "Please enter the price." }).int({ error: "Price in whole rupees, please." }).min(1, { error: "Please enter the price." }).max(10_00_000),
  colour: z.string().trim().max(120).default(""),
  colourFamily: z.enum(ids(COLOURS), { error: "Choose the main colour." }),
  blurb: z.string().trim().min(10, { error: "Describe the piece in a sentence or two." }).max(600),
  details: z.array(line).max(12).default([]),
  /** each size it is made in, in order, with how many are in stock */
  sizes: z
    .array(z.object({ size: z.string().trim().min(1).max(20), stock: z.number({ error: "How many of each size?" }).int().min(0).max(10_000) }))
    .min(1, { error: "Add at least one size." })
    .max(12)
    .refine((list) => new Set(list.map((x) => x.size.toLowerCase())).size === list.length, { error: "Each size only once, please." }),
  photos: z.array(photo).max(8, { error: "Up to 8 photos per piece." }),
  active: z.boolean().default(true),
});
export type ProductInput = z.infer<typeof productInput>;
