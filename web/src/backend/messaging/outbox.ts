import "server-only";

/**
 * The development outbox: while no SMS / email provider is configured, every message the
 * site would send is kept here (last 50) and shown at /dev/outbox — so sign-in codes and
 * reset links can be tested locally. It does not exist in production.
 */
export type OutboxMessage = { id: string; at: number; channel: "sms" | "email"; to: string; subject?: string; body: string; code?: string; link?: string };

const g = globalThis as unknown as { __drukOutbox?: OutboxMessage[] };
const box = () => (g.__drukOutbox ??= []);

export const isDev = process.env.NODE_ENV === "development";

export function record(m: Omit<OutboxMessage, "id" | "at">) {
  if (!isDev) return;
  box().unshift({ ...m, id: crypto.randomUUID(), at: Date.now() });
  box().splice(50);
}

export const outbox = () => (isDev ? box() : []);
