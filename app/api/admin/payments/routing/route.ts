import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { prisma } from "@/lib/prisma";
import { MAIN_GATEWAYS, isMainGateway, parseMainGateway } from "@/lib/payment-gateway";
import {
  listCountryRules,
  listOverrides,
  listRoutingLog,
  setCountryRule,
  setDonorOverride,
} from "@/lib/donations/donor-gateway-override";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Payment routing configuration: the main gateway, pinned donors and country rules.
 *
 * Gated on `generalSettings`, the same permission that already guards `payforEnabled` — this is
 * the switch that decides which rail charges a donor, so it belongs with the kill switch rather
 * than with reporting.
 *
 * Every write records who made it and why; `reason` is required and stored in the log, because a
 * pin with no stated reason is unreviewable six months later.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "generalSettings");
  if (denied) return denied;

  const [settings, overrides, countryRules, log] = await Promise.all([
    prisma.globalSettings.findFirst({ orderBy: { createdAt: "asc" }, select: { mainGateway: true, payforEnabled: true } }),
    listOverrides().catch(() => []),
    listCountryRules().catch(() => []),
    listRoutingLog(100).catch(() => []),
  ]);

  const userIds = overrides.map((row) => row.userId);
  const donors = userIds.length
    ? await prisma.user
        .findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true, phone: true } })
        .catch(() => [])
    : [];
  const byId = new Map(donors.map((donor) => [donor.id, donor]));

  return NextResponse.json(
    {
      ok: true,
      mainGateway: parseMainGateway(settings?.mainGateway),
      mainGatewayOptions: MAIN_GATEWAYS,
      payforEnabled: settings?.payforEnabled !== false,
      overrides: overrides.map((row) => ({ ...row, donor: byId.get(row.userId) ?? null })),
      countryRules,
      log,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "generalSettings");
  if (denied) return denied;

  const by = session?.user?.email ?? session?.user?.name ?? "unknown";
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = body.action;

  if (action === "mainGateway") {
    if (!isMainGateway(body.gateway)) {
      return NextResponse.json({ ok: false, error: "INVALID_GATEWAY" }, { status: 400 });
    }
    const existing = await prisma.globalSettings.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
    if (existing) {
      await prisma.globalSettings.update({ where: { id: existing.id }, data: { mainGateway: body.gateway } });
    } else {
      await prisma.globalSettings.create({ data: { mainGateway: body.gateway } });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "donor") {
    const result = await setDonorOverride({
      userId: String(body.userId ?? ""),
      choice: body.choice as never,
      reason: String(body.reason ?? ""),
      by,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "country") {
    const result = await setCountryRule({
      country: String(body.country ?? ""),
      choice: body.choice as never,
      matchBy: body.matchBy as never,
      reason: String(body.reason ?? ""),
      by,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  return NextResponse.json({ ok: false, error: "UNKNOWN_ACTION" }, { status: 400 });
}
