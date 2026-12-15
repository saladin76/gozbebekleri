import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { prisma } from "@/lib/prisma";
import {
  validateBankAccount,
  currencyCreateData,
  type BankAccountInput,
} from "@/lib/bank-accounts";

const PERMISSION = "bankTransfers" as const;

// PUT /api/admin/bank-accounts/[id] — replace an account and its currencies.
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, PERMISSION);
  if (denied) return denied;

  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as BankAccountInput;
  const invalid = validateBankAccount(body);
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });

  const existing = await prisma.bankAccount.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Currencies are replaced wholesale rather than diffed: the form posts the
  // complete set, and a half-applied diff would leave an account showing one
  // IBAN that was corrected and another that was not.
  const bank = await prisma.$transaction(async (tx) => {
    await tx.bankAccountCurrency.deleteMany({ where: { bankAccountId: id } });
    return tx.bankAccount.update({
      where: { id },
      data: {
        slug: body.slug!.trim(),
        name: body.name!.trim(),
        branch: body.branch?.trim() || null,
        swift: body.swift?.trim().toUpperCase() || null,
        holder: body.holder!.trim(),
        logo: body.logo?.trim() || null,
        ...(typeof body.order === "number" ? { order: body.order } : {}),
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
        currencies: { create: currencyCreateData(body) },
      },
      include: { currencies: { orderBy: { order: "asc" } } },
    });
  });

  return NextResponse.json({ bank });
}

// DELETE /api/admin/bank-accounts/[id]
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, PERMISSION);
  if (denied) return denied;

  const { id } = await params;
  const existing = await prisma.bankAccount.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Cascades to the currencies via the relation.
  await prisma.bankAccount.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
