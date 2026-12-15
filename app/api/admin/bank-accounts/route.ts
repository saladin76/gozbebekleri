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

/** The same permission that governs the bank-transfer receipts dashboard. */
const PERMISSION = "bankTransfers" as const;

// GET /api/admin/bank-accounts — every account, active or not.
export async function GET() {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, PERMISSION);
  if (denied) return denied;

  const banks = await prisma.bankAccount.findMany({
    orderBy: { order: "asc" },
    take: 100,
    include: { currencies: { orderBy: { order: "asc" } } },
  });
  return NextResponse.json({ banks });
}

// POST /api/admin/bank-accounts — create.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, PERMISSION);
  if (denied) return denied;

  const body = (await req.json().catch(() => ({}))) as BankAccountInput;
  const invalid = validateBankAccount(body);
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });

  const slug = body.slug!.trim();
  const clash = await prisma.bankAccount.findUnique({
    where: { slug },
    select: { id: true },
  });
  if (clash) {
    return NextResponse.json({ error: "An account with that slug already exists" }, { status: 409 });
  }

  const count = await prisma.bankAccount.count();
  const bank = await prisma.bankAccount.create({
    data: {
      slug,
      name: body.name!.trim(),
      branch: body.branch?.trim() || null,
      swift: body.swift?.trim().toUpperCase() || null,
      holder: body.holder!.trim(),
      logo: body.logo?.trim() || null,
      order: typeof body.order === "number" ? body.order : count,
      isActive: body.isActive !== false,
      currencies: { create: currencyCreateData(body) },
    },
    include: { currencies: true },
  });

  return NextResponse.json({ bank }, { status: 201 });
}
