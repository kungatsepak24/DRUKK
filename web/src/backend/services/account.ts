import "server-only";
import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";
import type { DB } from "@/database";
import { auditLog, newsletterSubscriber, order, user } from "@/database/schema";
import { IN_PROGRESS } from "@/shared/orders";
import { UserError } from "@/backend/result";
import { newsletterInput } from "@/backend/validation";

/**
 * Account-level rules that are not part of signing in.
 */

/**
 * A customer deletes their account. Their sessions, addresses, bag and wishlist go
 * with it. Past orders stay in the shop's books (as accounting law requires) but are no longer
 * linked to them. Refused while an order is still on its way, so nothing is left without an owner.
 */
export async function deleteAccount(db: DB, userId: string) {
  await db.transaction(async (tx) => {
    const [{ n }] = await tx
      .select({ n: count() })
      .from(order)
      .where(and(eq(order.userId, userId), inArray(order.status, IN_PROGRESS)));
    if (n > 0) throw new UserError("You have an order on its way. Once it has arrived you can delete your account — or message us and we will help.");
    await tx.insert(auditLog).values({ actorId: null, action: "account.deleted", entity: "user", entityId: userId });
    await tx.delete(user).where(eq(user.id, userId));
  });
}

/**
 * Someone joins the list from the footer form (a drop's early-access list keeps its own source).
 * Joining again simply re-activates the address. A drop's list outranks the footer: an address
 * that joined the early-access list keeps that mark even if it later uses the footer form.
 */
export async function subscribeToNewsletter(db: DB, input: unknown, source = "footer") {
  const { email, company } = newsletterInput.parse(input);
  if (company) return; // the hidden field was filled: a bot — say thank you, store nothing
  await db
    .insert(newsletterSubscriber)
    .values({ email, source })
    .onConflictDoUpdate({ target: newsletterSubscriber.email, set: { unsubscribedAt: null, ...(source !== "footer" && { source }) } });
}

/** How many addresses are on a list (not unsubscribed), for the back office. */
export async function listSize(db: DB, source: string) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(newsletterSubscriber)
    .where(and(eq(newsletterSubscriber.source, source), isNull(newsletterSubscriber.unsubscribedAt)));
  return n;
}

/** Everyone on a list, oldest first — the back office's CSV download. */
export async function listMembers(db: DB, source: string) {
  return db
    .select({ email: newsletterSubscriber.email, joinedAt: newsletterSubscriber.createdAt })
    .from(newsletterSubscriber)
    .where(and(eq(newsletterSubscriber.source, source), isNull(newsletterSubscriber.unsubscribedAt)))
    .orderBy(asc(newsletterSubscriber.createdAt));
}
