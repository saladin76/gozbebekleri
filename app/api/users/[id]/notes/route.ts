import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { prisma } from "@/lib/prisma";
import { cleanDonorNote, DONOR_NOTE_MAX } from "@/lib/dashboard/donor-file-notes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const isObjectId = (value: string) => /^[a-f\d]{24}$/i.test(value);

/**
 * Team notes on a donor's file: "called, bank said the card is blocked abroad", "asked us to
 * write to the other address".
 *
 * Staff-written only. Nothing here comes from the donor, and nothing here is shown to them.
 * Gated on `donors`, the permission that already governs seeing a donor's record at all.
 */
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "donors");
  if (denied) return denied;

  const { id } = await context.params;
  if (!isObjectId(id)) return NextResponse.json({ ok: false, error: "INVALID_USER" }, { status: 400 });

  const notes = await prisma.donorNote
    .findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 100 })
    .catch(() => []);
  return NextResponse.json({ ok: true, notes }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "donors");
  if (denied) return denied;

  const { id } = await context.params;
  if (!isObjectId(id)) return NextResponse.json({ ok: false, error: "INVALID_USER" }, { status: 400 });

  const body = (await request.json().catch(() => ({}))) as { body?: unknown };
  const text = cleanDonorNote(body.body);
  if (!text) {
    return NextResponse.json({ ok: false, error: "EMPTY_NOTE", max: DONOR_NOTE_MAX }, { status: 400 });
  }

  const donor = await prisma.user.findUnique({ where: { id }, select: { id: true } }).catch(() => null);
  if (!donor) return NextResponse.json({ ok: false, error: "USER_NOT_FOUND" }, { status: 404 });

  const note = await prisma.donorNote.create({
    data: {
      userId: id,
      body: text,
      authorId: (session?.user as { id?: string } | undefined)?.id ?? null,
      authorName: session?.user?.name ?? session?.user?.email ?? null,
    },
  });
  return NextResponse.json({ ok: true, note });
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "donors");
  if (denied) return denied;

  const { id } = await context.params;
  const noteId = request.nextUrl.searchParams.get("noteId") ?? "";
  if (!isObjectId(id) || !isObjectId(noteId)) {
    return NextResponse.json({ ok: false, error: "INVALID_REQUEST" }, { status: 400 });
  }
  // Scoped to this donor: a note id alone must not reach another donor's file.
  const removed = await prisma.donorNote.deleteMany({ where: { id: noteId, userId: id } });
  return NextResponse.json({ ok: removed.count > 0 });
}
