import { NextResponse } from "next/server";
import { getPublicBankAccounts } from "@/lib/bank-accounts";

/**
 * GET /api/bank-accounts — the public list, active accounts in display order.
 *
 * The transfer page reads these on the server and does not need this route,
 * but the donation-failed page and anything else offering a transfer option
 * can fetch them without duplicating the query.
 */
export async function GET() {
  const banks = await getPublicBankAccounts();
  return NextResponse.json(
    { banks },
    // Account details change rarely; a minute of edge cache keeps a burst of
    // donors off the database without making a correction wait.
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
  );
}
