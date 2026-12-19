"use server";

import { getDb } from "@/database";
import { allow } from "@/backend/rate-limit";
import { run, UserError } from "@/backend/result";
import { subscribeToNewsletter } from "@/backend/services/account";

/** The footer's "Subscribe" — at most 5 tries a minute from one visitor. */
export async function subscribe(input: unknown) {
  return run(async () => {
    if (!(await allow("newsletter", 5, 60_000))) throw new UserError("Too many tries — please wait a minute.");
    await subscribeToNewsletter(await getDb(), input);
    return true;
  });
}
