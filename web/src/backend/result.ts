import "server-only";
import { z } from "zod";

/**
 * Every server action answers with a Result: data, or a sentence the customer can read.
 * Unexpected failures are logged on the server and never leak details to the browser.
 */
export type Result<T> = { ok: true; data: T } | { ok: false; error: string; field?: string };

/** A problem the customer can fix ("That pincode does not look right"). */
export class UserError extends Error {
  constructor(
    message: string,
    public field?: string,
  ) {
    super(message);
  }
}

export class AuthError extends UserError {}

export async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message, field: e.field };
    if (e instanceof z.ZodError) {
      const i = e.issues[0];
      return { ok: false, error: i?.message ?? "Please check the form.", field: i?.path.join(".") };
    }
    console.error("[action]", e);
    return { ok: false, error: "Something went wrong on our side. Please try again in a moment." };
  }
}
