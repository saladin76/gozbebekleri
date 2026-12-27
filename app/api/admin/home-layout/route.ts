import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog, auditActorFromDashboardSession } from "@/lib/audit-log";
import {
  HOME_LAYOUT_ERRORS,
  HOME_SECTION_IDS,
  HOME_TOGGLE_ONLY_IDS,
  parseHomeLayout,
  validateHomeLayoutBody,
} from "@/lib/home-layout";
import type { Prisma } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Which homepage sections show, and in what order.
 *
 * Gated on `siteContent`, the permission that already covers the rest of what the public pages
 * display. Reading is tolerant and writing is strict — see `lib/home-layout.ts` for why.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "siteContent");
  if (denied) return denied;

  const settings = await prisma.globalSettings
    .findFirst({ orderBy: { createdAt: "asc" }, select: { homeLayout: true } })
    .catch(() => null);

  return NextResponse.json(
    {
      ok: true,
      layout: parseHomeLayout(settings?.homeLayout),
      sectionIds: HOME_SECTION_IDS,
      toggleIds: HOME_TOGGLE_ONLY_IDS,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PUT(request: NextRequest) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "siteContent");
  if (denied) return denied;

  const body = await request.json().catch(() => null);
  const checked = validateHomeLayoutBody(body);
  if (!checked.ok) {
    return NextResponse.json(
      { ok: false, error: checked.error, message: HOME_LAYOUT_ERRORS[checked.error] ?? HOME_LAYOUT_ERRORS.INVALID_BODY },
      { status: 400 },
    );
  }

  const existing = await prisma.globalSettings.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  const value = checked.value as unknown as Prisma.InputJsonValue;
  if (existing) {
    await prisma.globalSettings.update({ where: { id: existing.id }, data: { homeLayout: value } });
  } else {
    await prisma.globalSettings.create({ data: { homeLayout: value } });
  }

  const actor = auditActorFromDashboardSession(session!);
  const hidden = checked.value.sections.filter((section) => !section.enabled).map((section) => section.id);
  await writeAuditLog({
    ...actor,
    action: "HOME_LAYOUT_UPDATE",
    messageAr: `${actor.actorName ?? "مسؤول"} غيّر ترتيب الصفحة الرئيسية`,
    messageEn: `${actor.actorName ?? "Admin"} changed the homepage arrangement`,
    entityType: "GlobalSettings",
    entityId: existing?.id ?? "new",
    metadata: {
      order: checked.value.sections.map((section) => section.id),
      ...(hidden.length ? { hidden } : {}),
    },
  }).catch(() => undefined);

  return NextResponse.json({ ok: true, layout: checked.value });
}
