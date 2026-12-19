import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { auth } from "@/backend/auth/auth";
import { getDb } from "@/database";
import { auditLog, user as userTable } from "@/database/schema";
import { normalizeIndianMobile } from "@/shared/phone";
import { AuthError } from "@/backend/result";

/**
 * Who is asking — the one place the server reads the session (the Data Access Layer).
 * Staff are named in .env.local:  STAFF_PHONES=+9198…,+9197…   STAFF_EMAILS=owner@…
 * Their role follows that list on every request, so adding or removing a person there
 * is all it takes; nobody can promote themselves from the browser.
 */
function staffList() {
  const raw = `${process.env.STAFF_PHONES ?? ""},${process.env.STAFF_EMAILS ?? ""}`;
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => (s.includes("@") ? s.toLowerCase() : (normalizeIndianMobile(s) ?? s))),
  );
}

export type Viewer = { id: string; name: string; email: string; phone: string | null; role: string; isStaff: boolean };

/** The signed-in customer, read fresh from the database (once per request), or null. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  // read the request first: while a page is being pre-built there is no request, rendering
  // pauses here, and the database is never touched at build time
  const h = await headers();
  const db = await getDb();
  const s = await auth.api.getSession({ headers: h });
  if (!s) return null;
  const [row] = await db.select().from(userTable).where(eq(userTable.id, s.user.id)).limit(1);
  if (!row || row.banned) return null;

  const staff = staffList();
  const isStaff = staff.has(row.email.toLowerCase()) || (!!row.phoneNumber && staff.has(row.phoneNumber));
  const role = isStaff ? "admin" : row.role === "admin" ? "customer" : (row.role ?? "customer");
  if (role !== row.role) {
    await db.update(userTable).set({ role }).where(eq(userTable.id, row.id));
    await db.insert(auditLog).values({ actorId: null, action: isStaff ? "staff.granted" : "staff.removed", entity: "user", entityId: row.id, data: { via: "STAFF list in settings" } });
  }
  return { id: row.id, name: row.name, email: row.email, phone: row.phoneNumber, role, isStaff };
});

export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) throw new AuthError("Please sign in to continue.");
  return v;
}

export async function requireStaff(): Promise<Viewer> {
  const v = await requireViewer();
  if (!v.isStaff) throw new AuthError("This area is for DRUK staff only.");
  return v;
}
