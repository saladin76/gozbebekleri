/**
 * Repair the failure reasons the old reconciler overwrote.
 *
 * Lives behind the dashboard because the repair has to run against production data and nothing
 * else can reach it. Reads only, unless the body says `{"apply": true}`: a dry run is the default
 * so the summary can be read before anything is written.
 *
 * It never changes a status, an amount or a donor — only the text on rows that are already FAILED.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { repairFailureLabels } from "@/lib/donations/repair-failure-labels";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "revenue");
  if (denied) return denied;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const apply = body.apply === true;
  const limit = typeof body.limit === "number" && Number.isFinite(body.limit) ? body.limit : undefined;

  try {
    const summary = await repairFailureLabels({ apply, limit });
    return NextResponse.json({ ok: true, ...summary }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[repair-failure-labels] failed", error);
    return NextResponse.json({ ok: false, error: "Repair failed" }, { status: 500 });
  }
}
