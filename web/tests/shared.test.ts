import { describe, expect, it } from "vitest";
import { CATEGORIES, PRODUCTS } from "@/shared/catalog";
import { formatIndianMobile, normalizeIndianMobile } from "@/shared/phone";
import { lineExtras, shippingFor } from "@/shared/pricing";
import { NEXT_STATUS } from "@/shared/orders";

describe("mobile numbers", () => {
  it("accepts the ways people type an Indian mobile", () => {
    for (const typed of ["98765 43210", "+91-98765-43210", "098765 43210", "919876543210", "+91 9876543210"]) expect(normalizeIndianMobile(typed)).toBe("+919876543210");
  });
  it("refuses landlines, short numbers and numbers not starting 6–9", () => {
    for (const typed of ["12345", "04423456789", "5876543210", "98765 4321"]) expect(normalizeIndianMobile(typed)).toBeNull();
  });
  it("shows numbers the way Indians read them", () => {
    expect(formatIndianMobile("+919876543210")).toBe("+91 98765 43210");
  });
});

describe("price rules", () => {
  it("ships free from ₹4,000, ₹250 below, nothing for an empty bag", () => {
    expect(shippingFor(0)).toBe(0);
    expect(shippingFor(3999)).toBe(250);
    expect(shippingFor(4000)).toBe(0);
  });
  it("adds gift wrap", () => {
    expect(lineExtras({})).toBe(0);
    expect(lineExtras({ giftWrap: true })).toBe(149);
  });
});

describe("order journey", () => {
  it("never skips a step and never comes back from cancelled", () => {
    expect(NEXT_STATUS.placed).not.toContain("shipped");
    expect(NEXT_STATUS.cancelled).toEqual([]);
    expect(NEXT_STATUS.delivered).toEqual(["returned"]);
  });
});

describe("the DRUK 01 catalogue", () => {
  it("has two collections, and every piece belongs to one of them", () => {
    expect(CATEGORIES.map((c) => c.id)).toEqual(["winter", "summer"]);
    expect(PRODUCTS).toHaveLength(100);
    expect(PRODUCTS.every((p) => p.category === "winter" || p.category === "summer")).toBe(true);
  });

  it("opens every size with stock, and holds back the pieces under review", () => {
    expect(PRODUCTS.every((p) => p.sizes.length > 0 && p.sizes.every((s) => p.sizeStock[s] === 10))).toBe(true);
    expect(PRODUCTS.filter((p) => p.review)).toHaveLength(17);
    expect(PRODUCTS.filter((p) => p.review).every((p) => p.hidden)).toBe(true);
  });
});

describe("search", () => {
  it("finds pieces by every word typed, name matches first", async () => {
    const { searchPieces } = await import("@/shared/search");
    const hoodies = searchPieces(PRODUCTS, "black hoodie");
    expect(hoodies.length).toBeGreaterThan(2);
    expect(hoodies.every((p) => p.type.includes("hoodie") && /black/i.test(p.colour + p.name))).toBe(true);
    expect(searchPieces(PRODUCTS, "puffers").map((p) => p.slug)).toEqual(expect.arrayContaining(["puffer-jacket-black", "puffer-jacket-olive"]));
    expect(searchPieces(PRODUCTS, "")).toEqual([]);
    expect(searchPieces(PRODUCTS, "saree")).toEqual([]);
  });
});

describe("languages", () => {
  it("offers only English until the Tibetan words are in", async () => {
    const { LANGS, MULTILINGUAL } = await import("@/frontend/i18n");
    expect(LANGS.map((l) => l.code)).toEqual(["en"]);
    expect(MULTILINGUAL).toBe(false);
  });
});
