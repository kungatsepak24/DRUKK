import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { dbKind, getDb } from "@/database";

/** Is the site up, and can it reach its database? For uptime monitors and for a quick check by hand. */
export async function GET() {
  await connection();
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, database: dbKind() }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
