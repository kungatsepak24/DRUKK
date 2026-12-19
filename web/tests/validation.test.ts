import { describe, expect, it } from "vitest";
import { addressInput, checkoutInput } from "@/backend/validation";

const good = { fullName: "Lakshmi", phone: "98765 43210", line1: "12 Temple Street", city: "Chennai", state: "Tamil Nadu", pincode: "600004" };

describe("address form", () => {
  it("accepts a proper address and stores the mobile one way", () => {
    expect(addressInput.parse(good).phone).toBe("+919876543210");
  });
  it("refuses a PIN code starting with 0, or of the wrong length", () => {
    expect(addressInput.safeParse({ ...good, pincode: "060004" }).success).toBe(false);
    expect(addressInput.safeParse({ ...good, pincode: "60004" }).success).toBe(false);
  });
  it("refuses a state that does not exist", () => {
    expect(addressInput.safeParse({ ...good, state: "Atlantis" }).success).toBe(false);
  });
});

describe("checkout", () => {
  it("refuses an empty bag and malformed piece addresses", () => {
    const base = { addressId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() };
    expect(checkoutInput.safeParse({ ...base, lines: [] }).success).toBe(false);
    expect(checkoutInput.safeParse({ ...base, lines: [{ slug: "../etc/passwd", qty: 1 }] }).success).toBe(false);
    expect(checkoutInput.safeParse({ ...base, lines: [{ slug: "Not A Slug", qty: 1 }] }).success).toBe(false);
    // a well-formed address passes here; whether the piece exists is the database's call (orders.test.ts)
    expect(checkoutInput.safeParse({ ...base, lines: [{ slug: "a-new-piece", qty: 1 }] }).success).toBe(true);
  });
  it("refuses silly quantities", () => {
    const base = { addressId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() };
    expect(checkoutInput.safeParse({ ...base, lines: [{ slug: "logo-tee-black", size: "M", qty: 50 }] }).success).toBe(false);
  });
});
