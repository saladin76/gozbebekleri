import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { prisma } from "@/lib/prisma";
import {
  writeAuditLog,
  auditActorFromSiteSession,
  auditStreamForRole,
} from "@/lib/audit-log";
import { grantDonationView, hasDonationViewCookie } from "@/lib/donations/view-access";
import { ensureDonationRetryChainIndex } from "@/lib/donations/retry-chain-index";

/** How many rows one original order's retry chain may ever contain, in total. */
const MAX_RETRIES_PER_CHAIN = 3;

/**
 * POST /api/donations/[id]/retry
 *
 * Clones a failed (or stuck-unsettled) donation into a fresh row the donor
 * can complete checkout for. Cloning — rather than mutating the original
 * back to "PAID + paidAt=null" — keeps an audit trail of the failed attempt,
 * lets reporting count both the failed try and the successful retry, and
 * sidesteps the various provider integrity checks that bail on
 * already-FAILED rows.
 *
 * The clone:
 *   - is owned by the same donor
 *   - copies every campaign item + category item line (same amounts in the
 *     same currency)
 *   - preserves teamSupport / coverFees / fees / totalAmount
 *   - lives in the optimistic "PAID + paidAt: null" sentinel state — exactly
 *     the same as a brand-new POST /api/donations creates
 *   - is NEVER attached to the source donation's subscription (monthly
 *     retries go through the regular checkout dialog)
 *
 * Returns the new donation id; the caller picks the next-step URL based on
 * the original payment method (Stripe checkout vs PayFor 3DS).
 *
 * Auth: signed-in donor must own the donation. Guests can retry if they
 * can present the donation id (same "unguessable id = access token" model
 * the success page uses).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "Donation ID required" }, { status: 400 });
    }
    const session = await getServerSession(authOptions);

    const source = await prisma.donation.findUnique({
      where: { id },
      include: { items: true, categoryItems: true },
    });
    if (!source) {
      return NextResponse.json({ error: "Donation not found" }, { status: 404 });
    }

    // Only the donor (or an admin) can retry. Guests with the link are ok too
    // — the donation id is the only secret.
    if (session && session.user.id !== source.donorId && session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Refuse to retry an already-paid donation — that would charge twice.
    if (source.paidAt) {
      return NextResponse.json(
        { error: "This donation has already been settled.", alreadyPaid: true },
        { status: 400 }
      );
    }

    // Monthly subscriptions can't be cleanly cloned here — the subscription
    // itself was either created at the same time or never made, and Stripe
    // owns its lifecycle. Kick those donors back to the donation dialog
    // where the subscription path is properly wired.
    if (source.subscriptionId) {
      return NextResponse.json(
        {
          error:
            "Monthly subscription retries must go through the donation dialog on the campaign page.",
          subscriptionRetry: true,
        },
        { status: 400 }
      );
    }

    /* Cap the chain. Each retry clones a row and hands the caller the clone's own id, and this
       route says so itself: "the donation id is the only secret". Without a ceiling one id buys
       unlimited PENDING rows — a loop a bot can run, and the figure the association is currently
       measuring abandonment by.

       Counting depth alone is not enough: the same source row can be asked for clone after clone,
       each one depth 1. So the ceiling is on the whole chain — every row descending from the
       original order — which bounds it whatever shape it takes.

       Two concurrent retries can both read the count before either writes, so a determined caller
       may get one or two past the ceiling. That is a small constant, not a way back to unlimited
       attempts, and it is not worth a lock on a payment path. */
    const root = source.retryRootId ?? source.id;
    await ensureDonationRetryChainIndex();
    const alreadyInChain = await prisma.donation.count({ where: { retryRootId: root } });
    if (alreadyInChain >= MAX_RETRIES_PER_CHAIN) {
      return NextResponse.json(
        {
          error: "This donation has been retried too many times. Please start a new donation.",
          code: "RETRY_LIMIT_REACHED",
        },
        { status: 429 },
      );
    }

    const clone = await prisma.donation.create({
      data: {
        retryOfDonationId: source.id,
        retryRootId: root,
        retryDepth: (source.retryDepth ?? 0) + 1,
        amount: source.amount,
        amountUSD: source.amountUSD ?? undefined,
        currency: source.currency,
        teamSupport: source.teamSupport,
        coverFees: source.coverFees,
        fees: source.fees,
        totalAmount: source.totalAmount,
        status: "PENDING", // a gateway confirmation promotes this and sets paidAt
        locale: source.locale ?? undefined,
        attribution: source.attribution
          ? (source.attribution as object as object)
          : undefined,
        donorCountryCode: source.donorCountryCode ?? undefined,
        donorId: source.donorId,
        referralId: source.referralId ?? undefined,
        paymentMethod: source.paymentMethod,
        cardDetails: null,
        items: source.items.length
          ? {
              create: source.items.map((it) => ({
                campaignId: it.campaignId,
                amount: it.amount,
                amountUSD: it.amountUSD ?? undefined,
                shareCount: it.shareCount ?? undefined,
              })),
            }
          : undefined,
        categoryItems: source.categoryItems.length
          ? {
              create: source.categoryItems.map((it) => ({
                categoryId: it.categoryId,
                amount: it.amount,
                amountUSD: it.amountUSD ?? undefined,
              })),
            }
          : undefined,
      },
    });

    if (session) {
      const actor = auditActorFromSiteSession(session);
      await writeAuditLog({
        ...actor,
        action: "DONATION_RETRY_CREATED",
        messageAr: `${actor.actorName ?? "متبرع"} أعاد محاولة تبرع بعد فشل (${source.id} → ${clone.id})`,
        messageEn: `${actor.actorName ?? "donor"} retried a failed donation (${source.id} → ${clone.id})`,
        entityType: "Donation",
        entityId: clone.id,
        metadata: { sourceDonationId: source.id },
        stream: auditStreamForRole(actor.actorRole),
      });
    }

    const response = NextResponse.json({
      id: clone.id,
      provider: source.provider ?? null,
      paymentMethod: source.paymentMethod,
      currency: source.currency,
    });
    // Access carries over from the original; retrying a donation by its id alone grants none.
    return hasDonationViewCookie(req, source.id) ? grantDonationView(response, clone.id) : response;
  } catch (err) {
    console.error("[donation retry] failed:", err);
    return NextResponse.json(
      { error: "Failed to create retry donation" },
      { status: 500 }
    );
  }
}
