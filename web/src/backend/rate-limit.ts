import "server-only";
import { headers } from "next/headers";

/**
 * A small limit for public forms that are not part of signing in (sign-in has its own,
 * stored in the database). Counts requests per visitor address in this server's memory.
 */
const g = globalThis as unknown as { __drukHits?: Map<string, number[]> };
const hits = (): Map<string, number[]> => (g.__drukHits ??= new Map());

export async function allow(bucket: string, max: number, windowMs: number) {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "local").split(",")[0].trim();
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const recent = (hits().get(key) ?? []).filter((t: number) => now - t < windowMs);
  if (recent.length >= max) return false;
  recent.push(now);
  hits().set(key, recent);
  return true;
}
