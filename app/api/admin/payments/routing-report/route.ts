import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * How each gateway is actually doing.
 *
 * Reads the donations themselves rather than the routing configuration: what matters is not which
 * rail a donor was SENT to but which one took the money. A rule that sends a country to a gateway
 * that then declines three quarters of its cards is worse than no rule, and only this view shows it.
 *
 * `provider` is set by the gateway that answered, so a PENDING row with no provider is a donor who
 * never got that far — counted separately rather than folded into either rail's failure rate.
 */
function daysParam(request: NextRequest) {
  const raw = Number(request.nextUrl.searchParams.get("days"));
  if (!Number.isFinite(raw) || raw <= 0) return 30;
  return Math.min(Math.floor(raw), 365);
}

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "generalSettings");
  if (denied) return denied;

  const days = daysParam(request);
  const since = new Date(Date.now() - days * 86_400_000);
  const where = { createdAt: { gte: since }, paymentMethod: "CARD" as const };

  const [byProviderStatus, byCountry, noGateway] = await Promise.all([
    prisma.donation.groupBy({ by: ["provider", "status"], where, _count: { _all: true } }),
    prisma.donation.groupBy({
      by: ["donorCountryCode", "provider", "status"],
      where,
      _count: { _all: true },
    }),
    prisma.donation.count({ where: { ...where, provider: null, status: { not: "PAID" } } }),
  ]);

  type Tally = { paid: number; failed: number; pending: number; total: number };
  const blank = (): Tally => ({ paid: 0, failed: 0, pending: 0, total: 0 });
  const add = (tally: Tally, status: string, count: number) => {
    tally.total += count;
    if (status === "PAID") tally.paid += count;
    else if (status === "FAILED") tally.failed += count;
    else tally.pending += count;
  };

  const gateways = new Map<string, Tally>();
  for (const row of byProviderStatus) {
    const key = (row.provider ?? "NONE").toUpperCase();
    const tally = gateways.get(key) ?? blank();
    add(tally, row.status, row._count._all);
    gateways.set(key, tally);
  }

  const countries = new Map<string, Map<string, Tally>>();
  for (const row of byCountry) {
    const country = row.donorCountryCode ?? "UNKNOWN";
    const key = (row.provider ?? "NONE").toUpperCase();
    const perCountry = countries.get(country) ?? new Map<string, Tally>();
    const tally = perCountry.get(key) ?? blank();
    add(tally, row.status, row._count._all);
    perCountry.set(key, tally);
    countries.set(country, perCountry);
  }

  const rate = (tally: Tally) => (tally.total > 0 ? Math.round((tally.paid / tally.total) * 1000) / 10 : null);

  return NextResponse.json(
    {
      ok: true,
      days,
      gateways: [...gateways.entries()]
        .map(([gateway, tally]) => ({ gateway, ...tally, paidPercent: rate(tally) }))
        .sort((a, b) => b.total - a.total),
      byCountry: [...countries.entries()]
        .map(([country, perCountry]) => ({
          country,
          total: [...perCountry.values()].reduce((sum, tally) => sum + tally.total, 0),
          gateways: [...perCountry.entries()]
            .map(([gateway, tally]) => ({ gateway, ...tally, paidPercent: rate(tally) }))
            .sort((a, b) => b.total - a.total),
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 40),
      neverReachedAGateway: noGateway,
      notes: [
        "Rows are counted by the gateway that answered, not by the one the donor was sent to.",
        "`neverReachedAGateway` is a donor who left before any gateway was involved: neither rail's fault.",
        "A success rate below about 30 donations says almost nothing; read the totals first.",
      ],
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
