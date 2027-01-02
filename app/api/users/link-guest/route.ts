import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { prisma } from "@/lib/prisma";
import { hasDonationViewCookie } from "@/lib/donations/view-access";
import { linkGuestUserToTarget } from "@/lib/users/link-guest";

/**
 * Attach a guest-created donation (and every other guest donation under the
 * same anonymous user record) to the currently authenticated user.
 *
 * Only the browser that created the donation may claim it, proved by the signed cookie it was
 * given then. The id alone used to be enough, so any signed-in user who learned one could move a
 * guest's whole donation history, with their details, onto their own account.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => null)) as { donationId?: string } | null;
    const donationId = body?.donationId?.trim();
    if (!donationId) {
      return NextResponse.json({ error: "donationId is required" }, { status: 400 });
    }

    if (!hasDonationViewCookie(req, donationId)) {
      return NextResponse.json({ error: "NOT_THIS_BROWSER" }, { status: 403 });
    }

    const donation = await prisma.donation.findUnique({
      where: { id: donationId },
      select: { donorId: true, donor: { select: { email: true } } },
    });
    if (!donation) {
      return NextResponse.json({ error: "Donation not found" }, { status: 404 });
    }

    // Linking moves EVERY donation under the guest record, and that record was matched by an email
    // or phone somebody typed. Unless it holds only this one donation, the signed-in account must
    // have the same email, or donating once as "victim@..." would hand over the victim's history.
    const sameEmail =
      !!donation.donor.email &&
      donation.donor.email.toLowerCase() === session.user.email?.trim().toLowerCase();
    if (!sameEmail && donation.donorId !== session.user.id) {
      const owned = await prisma.donation.count({ where: { donorId: donation.donorId } });
      if (owned !== 1) {
        return NextResponse.json({ error: "EMAIL_MISMATCH" }, { status: 403 });
      }
    }

    const result = await linkGuestUserToTarget(donation.donorId, session.user.id);
    if (!result.ok) {
      const status = result.reason === "GUEST_NOT_ELIGIBLE" ? 409 : 400;
      return NextResponse.json({ error: result.reason }, { status });
    }

    return NextResponse.json({
      success: true,
      movedDonations: result.movedDonations,
      alreadyLinked: result.alreadyLinked ?? false,
    });
  } catch (error) {
    console.error("[link-guest]", error);
    return NextResponse.json({ error: "Failed to link guest donation" }, { status: 500 });
  }
}
