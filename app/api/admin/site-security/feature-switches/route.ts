import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { isFeatureKey } from "@/lib/site-security/feature-switches-policy";
import { readFeatureSwitches, readSwitchLog, writeFeatureSwitch } from "@/lib/site-security/feature-switches";
import { cardAttackState } from "@/lib/site-security/card-attack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The per-channel switches, and the card-testing signal beside them.
 *
 * Gated on `generalSettings`, like the emergency switch: closing a donation channel is the same
 * kind of decision, just a narrower one.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "generalSettings");
  if (denied) return denied;

  const [switches, log, attack] = await Promise.all([
    readFeatureSwitches(),
    readSwitchLog(50),
    cardAttackState().catch(() => null),
  ]);
  return NextResponse.json({ ok: true, switches, log, attack }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "generalSettings");
  if (denied) return denied;

  const body = (await request.json().catch(() => ({}))) as { key?: unknown; enabled?: unknown; reason?: unknown };
  if (!isFeatureKey(body.key) || typeof body.enabled !== "boolean") {
    return NextResponse.json({ ok: false, error: "INVALID_REQUEST" }, { status: 400 });
  }
  const result = await writeFeatureSwitch({
    key: body.key,
    enabled: body.enabled,
    reason: String(body.reason ?? ""),
    by: session?.user?.email ?? session?.user?.name ?? "unknown",
  });
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
