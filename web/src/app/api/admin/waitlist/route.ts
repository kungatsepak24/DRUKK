import { getDb } from "@/database";
import { getViewer } from "@/backend/auth/session";
import { listMembers } from "@/backend/services/account";
import { WAITLIST_SOURCE } from "@/shared/waitlist";

/** A cell that a spreadsheet will never read as a formula (=, +, -, @ at the start). */
const cell = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;

/** The DRUK 01 early-access list as a CSV file — staff only. */
export async function GET() {
  const v = await getViewer();
  if (!v?.isStaff) return new Response("Please sign in as staff.", { status: 403 });
  const rows = await listMembers(await getDb(), WAITLIST_SOURCE);
  const csv = ["email,joined", ...rows.map((r) => `${cell(r.email)},${r.joinedAt.toISOString()}`)].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="druk-01-early-access.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
