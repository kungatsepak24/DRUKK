import type { ProductType } from "./catalog";

/**
 * Size guides — real garment measurements, filled in by DRUK once each pattern is final.
 * A product page shows "Size guide" only for kinds of piece that have one here, so nothing
 * made up is ever shown to a customer. Example, for T-shirts (centimetres, laid flat):
 *
 *   tee: { unit: "cm", note: "Measured flat, armpit to armpit and shoulder to hem.",
 *          measures: [{ key: "chest", label: "Chest (half)" }, { key: "length", label: "Length" }],
 *          rows: { S: { chest: 0, length: 0 }, M: { … }, … } },
 */
export type SizeChart = {
  unit: "cm" | "in";
  note?: string;
  measures: { key: string; label: string }[];
  rows: Record<string, Record<string, number>>;
};

export const SIZE_GUIDE: Partial<Record<ProductType, SizeChart>> = {};
