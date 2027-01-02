import { validateDonationInput } from "@/lib/donation-input";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseLimit, parsePage } from "@/lib/pagination";
import { isValidLocale } from "@/lib/locales";
import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/options";
import { resolveReferralId } from "@/lib/referral-server";
import { userHasDashboardPermission } from "@/lib/dashboard/permissions";
import { inferLocaleFromRequest } from "@/lib/preferred-lang";
import { writeAuditLog, auditStreamForRole } from "@/lib/audit-log";
import { mintDonationFailToken } from "@/lib/donations/fail-token";
import { grantDonationView } from "@/lib/donations/view-access";
import {
  convertAmountInCurrencyToUsd,
  normalizeDonationCurrencyCode,
} from "@/lib/exchange/convert-amount-in-currency-to-usd";
import {
  countryCodeFromPhone,
  getDonorCountryCodeForSnapshot,
  normalizeDonorCountryCode,
} from "@/lib/donations/donor-country-code";
import { amountContradictsItsUsd } from "@/lib/cart/pricing";
import { resolveGuestDonor } from "@/lib/users/resolve-guest-donor";
import { BLOCKED_EMAIL_ERROR, isBlockedEmail } from "@/lib/security/blocked-emails";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const campaignId = searchParams.get("campaignId");
    const userId = searchParams.get("userId");
    const page = parsePage(searchParams.get("page"));
    const limit = parseLimit(searchParams.get("limit"));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      ...(userId && { donorId: userId }),
      ...(!userHasDashboardPermission(session.user, "revenue") && {
        donorId: session.user.id,
      }),
      ...(campaignId && { items: { some: { campaignId } } }),
    };

    // Get total count for pagination
    const total = await prisma.donation.count({ where });

    // Get donations with pagination
    const donations = await prisma.donation.findMany({
      where,
      include: {
        donor: {
          select: {
            name: true,
            email: true,
            image: true,
          },
        },
        items: {
          include: {
            campaign: {
              select: {
                title: true,
                images: true,
              },
            },
          },
        },
        comments: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      skip,
      take: limit,
    });

    return NextResponse.json({
      donations,
      pagination: {
        total,
        pages: Math.ceil(total / limit),
        page,
        limit,
      },
    });
  } catch (error) {
    console.error("Error fetching donations:", error);
    return NextResponse.json(
      { error: "Failed to fetch donations" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    const body = await request.json();
    const {
      items,
      currency: rawCurrency,
      teamSupport = 0,
      coverFees = false,
      type = "ONE_TIME",
      paymentMethod,
      cardDetails = null,
      referralCode,
      locale: donationLocale,
      guest,
    } = body;

    if (isBlockedEmail(session?.user?.email) || isBlockedEmail(guest?.email)) {
      return NextResponse.json({ error: BLOCKED_EMAIL_ERROR }, { status: 403 });
    }

    // Validate required fields
    if (!items?.length || !rawCurrency || !paymentMethod) {
      return NextResponse.json(
        { error: "Items, currency, and payment method are required" },
        { status: 400 }
      );
    }

    // A visitor who never opened the currency menu still carries the selector's
    // pseudo-code "DEFAULT" (components/CurrencySelector.tsx). This route only
    // resolved it for the USD conversion and stored the raw value on the donation,
    // so the row went to a gateway with a currency that does not exist: Stripe was
    // handed "default", and the PayFor path throws outright because there is no
    // DEFAULT rate to convert to lira. Either way the donation could only fail.
    // Resolve it once, here, so the stored row is chargeable.
    const currency = normalizeDonationCurrencyCode(rawCurrency);

    // Per-channel switches — the same gate as /api/donations, at the other creation path. A
    // switch enforced on one of the two is a switch that does not work.
    const channelRefusal = await import("@/lib/site-security/feature-switches")
      .then((m) => m.donationChannelRefusal(
        { paymentMethod, donationType: type, signedIn: Boolean(session?.user?.id) },
        donationLocale ?? request.cookies.get("NEXT_LOCALE")?.value ?? null,
      ))
      .catch(() => null);
    if (channelRefusal) {
      return NextResponse.json(
        { error: channelRefusal.message, code: channelRefusal.code },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    // Donation guard (observe-only in this release, Minber #237). Loaded lazily and fail-open, so a guard
    // problem can never stop a donation or affect payment processing.
    const donationGuard = await import("@/lib/site-security/donation-guard")
      .then((m) => m.checkDonationGuard(request, { paymentMethod: String(paymentMethod), userId: session?.user?.id ?? null, email: session?.user?.email ?? guest?.email, phone: guest?.phone, deviceId: (body?.attribution as Record<string, unknown> | undefined)?.session_id }))
      .catch(() => ({ response: null, keys: null }));
    if (donationGuard.response) return donationGuard.response;

    // Resolve donor
    let donorId: string;
    let donorName: string | null = null;

    if (session?.user?.id) {
      donorId = session.user.id;
      donorName = session.user.name ?? null;
    } else if (guest) {
      const guestPhone = guest.phone || undefined;
      const guestCountry =
        normalizeDonorCountryCode(guest.countryCode) ?? countryCodeFromPhone(guestPhone) ?? undefined;
      const resolved = await resolveGuestDonor(
        prisma,
        {
          firstName: guest.firstName,
          lastName: guest.lastName,
          email: guest.email,
          phone: guest.phone,
          countryCode: guestCountry ?? null,
          city: guest.city ?? null,
          region: guest.region ?? null,
        },
        { preferredLang: inferLocaleFromRequest(request, donationLocale) ?? null }
      );
      donorId = resolved.donorId;
      donorName = resolved.donorName;
    } else {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const donorCountrySnapshot =
      session?.user?.id
        ? (await getDonorCountryCodeForSnapshot(prisma, donorId)) ?? undefined
        : normalizeDonorCountryCode(guest?.countryCode) ??
          countryCodeFromPhone(guest?.phone) ??
          ((await getDonorCountryCodeForSnapshot(prisma, donorId)) ?? undefined);

    // Card payments are handled via PayFor 3D Secure redirect flow (we do not store PAN/CVV).

    // Calculate totals
    const totalAmount = (items as { amount: number }[]).reduce(
      (sum: number, item: { amount: number }) => sum + item.amount,
      0
    );
    const fees = (totalAmount + teamSupport) * 0.03;
    const finalTotalAmount = totalAmount + teamSupport + (coverFees ? fees : 0);

    // The payment hardening added this check to /api/donations and /api/stripe/intent
    // but not here, so the cart went on summing `item.amount` straight out of the
    // request body. A zero, negative, NaN or absurd amount flowed into the stored
    // total and into DonationItem rows — and those rows move a campaign's public
    // progress, so a crafted request could drive a campaign's figures up or down
    // without a single lira being paid. Verified against production: this route
    // accepted an item with amount 0 and created the donation.
    const invalidAmounts = validateDonationInput({
      items,
      teamSupport,
      currency,
      total: finalTotalAmount,
    });
    if (invalidAmounts) {
      return NextResponse.json(invalidAmounts, { status: 400 });
    }

    const currencyNorm = normalizeDonationCurrencyCode(currency);
    let donationTotalUsd: number;
    try {
      donationTotalUsd = await convertAmountInCurrencyToUsd(finalTotalAmount, currencyNorm);
    } catch (e) {
      console.error("[cart/payment] convert total to USD:", e);
      return NextResponse.json(
        { error: "Exchange rate unavailable. Please try again in a moment." },
        { status: 503 }
      );
    }

    type CartItemIn = {
      campaignId: string;
      amount: number;
      amountUSD?: number;
      shareCount?: number;
    };

    let itemsResolved: Array<{
      campaignId: string;
      amount: number;
      amountUSD: number;
      shareCount?: number;
    }>;

    try {
      itemsResolved = await Promise.all(
        (items as CartItemIn[]).map(async (item) => ({
          campaignId: item.campaignId,
          amount: item.amount,
          amountUSD: await convertAmountInCurrencyToUsd(item.amount, currencyNorm),
          ...(item.shareCount != null && item.shareCount > 0
            ? { shareCount: Math.floor(item.shareCount) }
            : {}),
        }))
      );
    } catch (e) {
      console.error("[cart/payment] convert lines to USD:", e);
      return NextResponse.json(
        { error: "Exchange rate unavailable. Please try again in a moment." },
        { status: 503 }
      );
    }

    if (itemsResolved.some((item, i) => amountContradictsItsUsd((items as CartItemIn[])[i]?.amountUSD, item.amountUSD))) {
      console.error("[cart/payment] refused: amounts do not match the currency", { currency: currencyNorm });
      return NextResponse.json(
        { error: "The cart amounts do not match the selected currency. Please refresh the page.", code: "CART_CURRENCY_MISMATCH" },
        { status: 409 }
      );
    }

    // Verify all campaigns exist and are active
    const campaignIds = (items as { campaignId: string }[]).map((item) => item.campaignId);
    const campaigns = await prisma.campaign.findMany({
      where: { id: { in: campaignIds } },
    });

    // Distinct projects: the same one may be in the cart twice.
    if (campaigns.length !== new Set(campaignIds).size) {
      return NextResponse.json(
        { error: "One or more campaigns not found" },
        { status: 404 }
      );
    }

    if (campaigns.some((campaign) => !campaign.isActive)) {
      return NextResponse.json(
        { error: "One or more campaigns are not active" },
        { status: 400 }
      );
    }

    const referralId = await resolveReferralId(referralCode);

    const validLocale =
      donationLocale && isValidLocale(String(donationLocale).toLowerCase())
        ? String(donationLocale).toLowerCase()
        : null;

    if (type === "MONTHLY") {
      const nextBilling = new Date();
      nextBilling.setUTCMonth(nextBilling.getUTCMonth() + 1);
      nextBilling.setUTCHours(0, 0, 0, 0);

      const result = await prisma.$transaction(async (tx) => {
        const sub = await tx.subscription.create({
          data: {
            status: "ACTIVE",
            amount: totalAmount,
            amountUSD: donationTotalUsd,
            currency,
            teamSupport,
            coverFees,
            paymentMethod,
            cardDetails: paymentMethod === "CARD" ? cardDetails : null,
            donorId: donorId,
            referralId: referralId ?? undefined,
            nextBillingDate: nextBilling,
            lastBillingDate: new Date(),
            items: {
              create: itemsResolved.map((item) => ({
                campaignId: item.campaignId,
                amount: item.amount,
                amountUSD: item.amountUSD,
                ...(item.shareCount != null && item.shareCount > 0
                  ? { shareCount: item.shareCount }
                  : {}),
              })),
            },
          },
        });

        const donation = await tx.donation.create({
          data: {
            amount: totalAmount,
            amountUSD: donationTotalUsd,
            teamSupport,
            coverFees,
            currency,
            fees: coverFees ? fees : 0,
            totalAmount: finalTotalAmount,
            status: "PENDING", // not PAID until a gateway confirms and sets paidAt
            locale: validLocale ?? undefined,
            donorCountryCode: donorCountrySnapshot,
            donorId: donorId,
            referralId: referralId ?? undefined,
            subscriptionId: sub.id,
            paymentMethod,
            cardDetails: null,
            items: {
              create: itemsResolved.map((item) => ({
                campaignId: item.campaignId,
                amount: item.amount,
                amountUSD: item.amountUSD,
                ...(item.shareCount != null && item.shareCount > 0
                  ? { shareCount: item.shareCount }
                  : {}),
              })),
            },
          },
          include: {
            donor: { select: { name: true, email: true } },
            items: { include: { campaign: { select: { title: true } } } },
          },
        });

        if (validLocale) {
          const donor = await tx.user.findUnique({
            where: { id: donorId },
            select: { preferredLang: true },
          });
          if (donor && donor.preferredLang == null) {
            await tx.user.update({
              where: { id: donorId },
              data: { preferredLang: validLocale },
            });
          }
        }

        return { subscription: sub, donation };
      }, { timeout: 15000 });

      const d = result.donation;
      const actorRole = session?.user?.role ?? "DONOR";
      await writeAuditLog({
        actorId: donorId,
        actorName: donorName,
        actorRole,
        action: "DONATION_MONTHLY_CHECKOUT_START",
        messageAr: `${donorName ?? "متبرع"} بدأ عملية دفع اشتراكًا شهريًا عبر السلة (≈ ${donationTotalUsd.toFixed(0)} USD لكل دورة)`,
        entityType: "Donation",
        entityId: d.id,
        metadata: { amountUSD: donationTotalUsd, via: "cart_payment", status: "PENDING", provider: "PAYFOR" },
        stream: auditStreamForRole(actorRole),
      });

      void import("@/lib/site-security/donation-guard").then((m) => m.recordDonationGuardAttempt(donationGuard, [result.donation?.id])).catch(() => undefined);
      return grantDonationView(NextResponse.json({
        success: true,
        subscription: result.subscription,
        donation: result.donation,
        failToken: result.donation?.id ? mintDonationFailToken(result.donation.id) : null,
      }), result.donation?.id);
    }

    const donation = await prisma.$transaction(async (tx) => {
      const d = await tx.donation.create({
        data: {
          amount: totalAmount,
          amountUSD: donationTotalUsd,
          teamSupport,
          coverFees,
          currency,
          fees: coverFees ? fees : 0,
          totalAmount: finalTotalAmount,
          status: "PENDING", // not PAID until a gateway confirms and sets paidAt
          locale: validLocale ?? undefined,
          donorCountryCode: donorCountrySnapshot,
          donorId: donorId,
          referralId: referralId ?? undefined,
          paymentMethod,
          cardDetails: null,
          items: {
            create: itemsResolved.map((item) => ({
              campaignId: item.campaignId,
              amount: item.amount,
              amountUSD: item.amountUSD,
              ...(item.shareCount != null && item.shareCount > 0
                ? { shareCount: item.shareCount }
                : {}),
            })),
          },
        },
        include: {
          donor: { select: { name: true, email: true } },
          items: { include: { campaign: { select: { title: true } } } },
        },
      });

      if (validLocale) {
        const donor = await tx.user.findUnique({
          where: { id: donorId },
          select: { preferredLang: true },
        });
        if (donor && donor.preferredLang == null) {
          await tx.user.update({
            where: { id: donorId },
            data: { preferredLang: validLocale },
          });
        }
      }

      return d;
    }, { timeout: 15000 });

    const actorRole = session?.user?.role ?? "DONOR";
    await writeAuditLog({
      actorId: donorId,
      actorName: donorName,
      actorRole,
      action: "DONATION_ONE_TIME_CHECKOUT_START",
      messageAr: `${donorName ?? "متبرع"} بدأ عملية دفع تبرعًا لمرة واحدة عبر السلة (≈ ${donationTotalUsd.toFixed(0)} USD)`,
      entityType: "Donation",
      entityId: donation.id,
      metadata: { amountUSD: donationTotalUsd, via: "cart_payment", status: "PENDING", provider: "PAYFOR" },
      stream: auditStreamForRole(actorRole),
    });

    void import("@/lib/site-security/donation-guard").then((m) => m.recordDonationGuardAttempt(donationGuard, [donation.id])).catch(() => undefined);
    return grantDonationView(NextResponse.json({
      success: true,
      donation,
      failToken: mintDonationFailToken(donation.id),
    }), donation.id);
  } catch (error) {
    console.error("Error creating donation:", error);
    return NextResponse.json(
      { error: "Failed to create donation" },
      { status: 500 }
    );
  }
}
