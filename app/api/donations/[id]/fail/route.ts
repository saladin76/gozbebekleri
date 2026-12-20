import { after, NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { prisma } from "@/lib/prisma";
import { dispatchEvent } from "@/lib/events/dispatch";
import { sendDonationFailedConversions } from "@/lib/tracking/donation-conversion-server";
import { donationFailTokenMatches } from "@/lib/donations/fail-token";

/**
 * Mark a donation as FAILED.
 *
 * Called from the browser when a payment provider returns an inline error
 * (e.g. Stripe Elements `confirmPayment` rejects the card) so the row can't be
 * left dangling at status=PAID. Idempotent — re-marking an already-FAILED
 * donation is a no-op, and we never overwrite a donation that has already
 * been confirmed paid (paidAt is set).
 *
 * Authorized by the donor's own session when they have one, or by a
 * `failToken` (lib/donations/fail-token.ts) minted once in the response that
 * created this donation. Most donors are guests with no session at all, so a
 * session-only check would lock out exactly the callers this is meant to
 * protect — the fix would be correct for registered donors and silently
 * inert for everyone else. Without either, the endpoint is a public write:
 * anyone who enumerates a donation id could flip an in-flight payment to
 * FAILED, store an attacker-chosen error message and fire DONATION_FAILED
 * events and the matching Meta conversions.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "Missing donation id" }, { status: 400 });
  }

  let reason = "client_reported_failure";
  let failToken: unknown;
  try {
    const body = await req.json().catch(() => ({}));
    if (typeof body?.reason === "string" && body.reason.length <= 500) {
      reason = body.reason;
    }
    failToken = body?.failToken;
  } catch {
    /* fall through with default reason */
  }

  const session = await getServerSession(authOptions);

  try {
    const donation = await prisma.donation.findUnique({
      where: { id },
      select: { id: true, status: true, paidAt: true, donorId: true },
    });

    if (!donation) {
      return NextResponse.json({ error: "Donation not found" }, { status: 404 });
    }

    const ownedBySession = !!session?.user?.id && donation.donorId === session.user.id;
    const ownedByToken = !ownedBySession && donationFailTokenMatches(donation.id, failToken);
    if (!ownedBySession && !ownedByToken) {
      // 404, not 401/403: neither would confirm the id exists to someone probing.
      return NextResponse.json({ error: "Donation not found" }, { status: 404 });
    }

    // Don't downgrade a confirmed payment — a webhook may have already marked it PAID.
    if (donation.paidAt) {
      return NextResponse.json({ ok: true, alreadyPaid: true });
    }

    if (donation.status === "FAILED") {
      return NextResponse.json({ ok: true, alreadyFailed: true });
    }

    await prisma.donation.update({
      where: { id },
      data: {
        status: "FAILED",
        providerErrorMessage: reason,
        providerTxnResult: "Failed",
      },
    });
    after(() => dispatchEvent("DONATION_FAILED", { donationId: id }));
    // Seed Meta with the failed attempt — browser pixel fires the matching
    // DonateFailed hit with event_id `${id}_failed` so the pair deduplicates.
    void sendDonationFailedConversions(id);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[donations/:id/fail] Error:", err);
    return NextResponse.json({ error: "Failed to mark donation" }, { status: 500 });
  }
}
