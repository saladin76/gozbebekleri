import {
  campaignWhereForDonationSearch,
  campaignTranslationWhereForDonationSearch,
  categoryWhereForDonationSearch,
  categoryTranslationWhereForDonationSearch,
  donationWhereForIds,
  donationWhereForDonorSearch,
  userWhereForDonorSearch,
} from "@/lib/dashboard/donation-search";
import { resolveDonationRelationFilterIds } from "@/lib/dashboard/donation-relation-filters";
import { accountingDateWhere, canUseAccountingDate } from "@/lib/dashboard/accounting-date-where";
import { donationStatusWhere } from "@/lib/dashboard/donation-usd-revenue";
import { donationProviderWhere } from "@/lib/dashboard/donation-provider-filter";
import { dashboardLocaleWhere, dashboardCountryWhere } from "@/lib/dashboard/donation-location-scope";
import { NextRequest, NextResponse } from "next/server";
import { mintDonationFailToken } from "@/lib/donations/fail-token";
import { grantDonationView } from "@/lib/donations/view-access";
import { prisma } from "@/lib/prisma";
import { isValidLocale } from "@/lib/locales";
import { getServerSession } from "next-auth";
import { authOptions } from "../auth/[...nextauth]/options";
import { resolveNewCardPaymentRoute } from "@/lib/donations/payment-routing-server";
import { resolveReferralId } from "@/lib/referral-server";
import { isRevenueDashboardUser } from "@/lib/dashboard/api-auth";
import { writeAuditLog, auditStreamForRole } from "@/lib/audit-log";
import {
  convertAmountInCurrencyToUsd,
  normalizeDonationCurrencyCode,
} from "@/lib/exchange/convert-amount-in-currency-to-usd";
import {
  countryCodeFromPhone,
  getDonorCountryCodeForSnapshot,
  normalizeDonorCountryCode,
} from "@/lib/donations/donor-country-code";
import { sanitizeDonationAttribution } from "@/lib/attribution/sanitize";
import { inferLocaleFromRequest } from "@/lib/preferred-lang";
import { resolveGuestDonor } from "@/lib/users/resolve-guest-donor";
import { BLOCKED_EMAIL_ERROR, isBlockedEmail } from "@/lib/security/blocked-emails";
import { istanbulDateKeysToUtcRange } from "@/lib/admin/istanbul-calendar";
import { validateDonationInput } from "@/lib/donation-input";
import {
  assertImpactAmountMatches,
  impactLinesCreateData,
  ImpactSelectionError,
  resolveImpactSelection,
  type ResolvedImpactSelection,
} from "@/lib/impact/server";

// GET /api/donations - Get all donations (admin) or user's donations
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const campaignId = searchParams.get("campaignId");
    const userId = searchParams.get("userId");
    const categoryId = searchParams.get("categoryId");
    const referralId = searchParams.get("referralId");
    const search = searchParams.get("search")?.trim();
    const startParam = searchParams.get("start"); // YYYY-MM-DD
    const endParam = searchParams.get("end"); // YYYY-MM-DD
    const sortBy = (searchParams.get("sortBy") || "date") as "date" | "amount";
    const sortOrder = (searchParams.get("sortOrder") || "desc") as "asc" | "desc";
    const page = parseInt(searchParams.get("page") || "1");
    const limit = Math.min(parseInt(searchParams.get("limit") || "10") || 10, 100);
    const skip = (page - 1) * limit;

    // Dashboard sends YYYY-MM-DD keys in the Istanbul calendar — interpret
    // both ends as Istanbul day boundaries so the donations list agrees with
    // the chart/stats (UTC midnight was clipping 3 hours off every day).
    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (startParam && endParam) {
      const r = istanbulDateKeysToUtcRange(startParam, endParam);
      dateFilter.gte = r.startDate;
      dateFilter.lte = r.endDate;
    } else if (startParam) {
      dateFilter.gte = istanbulDateKeysToUtcRange(startParam, startParam).startDate;
    } else if (endParam) {
      dateFilter.lte = istanbulDateKeysToUtcRange(endParam, endParam).endDate;
    }

    const isAdmin = isRevenueDashboardUser(session);
    const subscriptionOnly =
      isAdmin &&
      (searchParams.get("subscriptionOnly") === "true" || searchParams.get("subscriptionOnly") === "1");
    const donationTypeFilter = isAdmin ? searchParams.get("donationType") : null;
    const statusFilter = isAdmin ? searchParams.get("status") : null;
    const localeFilter = isAdmin ? searchParams.get("locale")?.trim() : null;
    const countryFilter = isAdmin ? searchParams.get("country")?.trim() : null;

    // Explicit opt-in only: existing donor and admin listing clients still
    // filter by creation date. The dashboard's settled-date view follows the
    // chart's paidAt/createdAt financial calendar, and requires revenue access.
    const useAccountingDate = canUseAccountingDate({
      revenueAuthorized: isAdmin,
      dateBasis: searchParams.get("dateBasis"),
      start: startParam,
      end: endParam,
    });
    const accountingWhere = useAccountingDate
      ? accountingDateWhere(
          statusFilter,
          dateFilter.gte as Date,
          dateFilter.lte as Date
        )
      : null;

    const baseWhere: Record<string, unknown> = {
      ...(userId && { donorId: userId }),
      ...(referralId && isAdmin && { referralId }),
      ...(subscriptionOnly && { subscriptionId: { not: null } }),
      ...(donationTypeFilter === "MONTHLY" && { subscriptionId: { not: null } }),
      ...(!isAdmin && { donorId: session.user.id }),
      ...(!useAccountingDate && Object.keys(dateFilter).length > 0 && { createdAt: dateFilter }),
    };
    // Resolve project/category links using their scalar ObjectId columns first.
    // This keeps the main donation query on Donation fields and avoids a slow
    // nested relation traversal on the high-volume dashboard listing.
    const relatedFilters: Record<string, unknown>[] = [];
    const relationIds = await resolveDonationRelationFilterIds({
      campaignId,
      categoryId: isAdmin ? categoryId : null,
    });
    if (campaignId && campaignId !== "all") {
      const donationIds = relationIds.campaignDonationIds ?? [];
      relatedFilters.push(donationWhereForIds(donationIds));
    }

    if (categoryId && categoryId !== "all" && isAdmin) {
      relatedFilters.push(donationWhereForIds(relationIds.categoryDonationIds ?? []));
    }

    // Search donor/project/category fields in their owning collections first,
    // then join back through scalar IDs. The old mixed OR also applied
    // `contains` to the ObjectId-backed donation id, which made every non-empty
    // search fail on MongoDB.
    let searchWhere: Record<string, unknown> | null = null;
    if (search && isAdmin) {
      const [
        matchingDonors,
        matchingDonations,
        matchingCampaigns,
        matchingCampaignTranslations,
        matchingCategories,
        matchingCategoryTranslations,
      ] = await Promise.all([
        prisma.user.findMany({
          where: userWhereForDonorSearch(search),
          select: { id: true },
        }),
        prisma.donation.findMany({
          where: { providerOrderId: { contains: search, mode: "insensitive" } },
          select: { id: true },
        }),
        prisma.campaign.findMany({
          where: campaignWhereForDonationSearch(search),
          select: { id: true },
        }),
        prisma.campaignTranslation.findMany({
          where: campaignTranslationWhereForDonationSearch(search),
          select: { campaignId: true },
        }),
        prisma.category.findMany({
          where: categoryWhereForDonationSearch(search),
          select: { id: true },
        }),
        prisma.categoryTranslation.findMany({
          where: categoryTranslationWhereForDonationSearch(search),
          select: { categoryId: true },
        }),
      ]);
      const donorIds = matchingDonors.map(({ id }) => id);
      const campaignIds = [...new Set([
        ...matchingCampaigns.map(({ id }) => id),
        ...matchingCampaignTranslations.map(({ campaignId }) => campaignId),
      ])];
      const categoryIds = [...new Set([
        ...matchingCategories.map(({ id }) => id),
        ...matchingCategoryTranslations.map(({ categoryId }) => categoryId),
      ])];
      const [campaignDonationLinks, categoryDonationLinks] = await Promise.all([
        campaignIds.length > 0
          ? prisma.donationItem.findMany({
              where: { campaignId: { in: campaignIds } },
              select: { donationId: true },
            })
          : Promise.resolve([]),
        categoryIds.length > 0
          ? prisma.donationCategoryItem.findMany({
              where: { categoryId: { in: categoryIds } },
              select: { donationId: true },
            })
          : Promise.resolve([]),
      ]);
      const matchingDonationIds = [
        ...new Set([
          ...matchingDonations.map(({ id }) => id),
          ...campaignDonationLinks.map(({ donationId }) => donationId),
          ...categoryDonationLinks.map(({ donationId }) => donationId),
          ...(/^[a-f0-9]{24}$/i.test(search) ? [search] : []),
        ]),
      ];
      if (donorIds.length === 0 && matchingDonationIds.length === 0) {
        return NextResponse.json({
          donations: [],
          pagination: { total: 0, pages: 0, page, limit },
        });
      }
      searchWhere = donationWhereForDonorSearch(donorIds, matchingDonationIds);
    }

    // Language and country take several values too (Minber #282).
    const localeWhere = dashboardLocaleWhere(localeFilter);
    const countryWhere = dashboardCountryWhere(countryFilter);

    // ONE_TIME means "no subscriptionId". MongoDB may store it as null or
    // omit the field entirely; cover both with isSet:false || null.
    const donationTypeWhere =
      donationTypeFilter === "ONE_TIME"
        ? { OR: [{ subscriptionId: null }, { subscriptionId: { isSet: false } }] }
        : null;

    // Inline (no new import: sandboxed route tests load this file with a fixed import list). Must equal SOURCE_CHANNELS (#260).
    const DONATION_SOURCE_CHANNELS: readonly string[] = ["facebook", "instagram", "whatsapp", "email", "google_ads", "google_search", "tiktok", "direct", "other", "unknown"];
    const sourceParam = (searchParams.get("source") ?? "").trim();
    const sourceWhere = isAdmin && DONATION_SOURCE_CHANNELS.includes(sourceParam) ? { sourceChannel: sourceParam } : null;
    // ناجح / قيد التأكيد / فاشل, as the dashboard tables show them (PAID = settled, PENDING = awaiting the gateway).
    const statusWhere = donationStatusWhere(statusFilter);
    const providerWhere = isAdmin ? donationProviderWhere(searchParams.get("provider")) : null;
    const extraFilters = [...relatedFilters, searchWhere, localeWhere, countryWhere, donationTypeWhere, statusWhere, providerWhere, sourceWhere, accountingWhere].filter((w) => w != null);
    const where: Record<string, unknown> =
      extraFilters.length > 0 ? { AND: [baseWhere, ...extraFilters] } : baseWhere;

    const orderBy =
      sortBy === "amount"
        ? { amountUSD: sortOrder }
        : { createdAt: sortOrder };

    const total = await prisma.donation.count({ where });
    const donations = await prisma.donation.findMany({
      where,
      include: {
        donor: { select: { id: true, name: true, email: true, image: true } },
        items: { include: { campaign: { select: { id: true, title: true, images: true } } } },
        categoryItems: { include: { category: { select: { id: true, name: true } } } },
        comments: { orderBy: { createdAt: "desc" }, take: 1 },
        referral: { select: { id: true, code: true, name: true } },
      },
      orderBy,
      skip,
      take: limit,
    });
    // Subscription payment sequence: is this row the signup charge or the Nth
    // automatic renewal? Stripe's `billingReason` is authoritative when present;
    // for legacy rows we fall back to the row's position within its subscription.
    // Ranked over the whole subscription (not just this page) so paging can't
    // change a donation's cycle number.
    const pageSubscriptionIds = [
      ...new Set(donations.map((d) => d.subscriptionId).filter(Boolean) as string[]),
    ];
    const cycleById = new Map<string, number>();
    if (pageSubscriptionIds.length > 0) {
      const siblings = await prisma.donation.findMany({
        where: { subscriptionId: { in: pageSubscriptionIds }, status: "PAID" },
        select: { id: true, subscriptionId: true, paidAt: true, createdAt: true },
      });
      const bySubscription = new Map<string, typeof siblings>();
      for (const row of siblings) {
        const key = row.subscriptionId!;
        const list = bySubscription.get(key) ?? [];
        list.push(row);
        bySubscription.set(key, list);
      }
      for (const list of bySubscription.values()) {
        list
          .sort(
            (a, b) =>
              (a.paidAt ?? a.createdAt).getTime() - (b.paidAt ?? b.createdAt).getTime()
          )
          .forEach((row, index) => cycleById.set(row.id, index + 1));
      }
    }

    const formattedDonations = donations.map((donation) => ({
      ...donation,
      type: donation.subscriptionId ? ("MONTHLY" as const) : ("ONE_TIME" as const),
      subscriptionCycle: donation.subscriptionId ? cycleById.get(donation.id) ?? null : null,
      isRecurringCharge: donation.subscriptionId
        ? donation.billingReason
          ? donation.billingReason !== "subscription_create"
          : (cycleById.get(donation.id) ?? 1) > 1
        : false,
      fees: donation.fees,
      teamSupport: donation.teamSupport,
      // Legacy rows can have paymentMethod unset in MongoDB even though every
      // current create path sets CARD. Default to CARD on read so
      // table cells / receipts never render blank.
      paymentMethod: donation.paymentMethod ?? "CARD",
      donor: donation.donor,
      campaigns: donation.items.map((item) => ({ id: item.campaign.id, title: item.campaign.title, images: item.campaign.images })),
      categories: (donation.categoryItems ?? []).map((ci) => ({ id: ci.category.id, name: ci.category.name })),
      referral: donation.referral ? { id: donation.referral.id, code: donation.referral.code, name: donation.referral.name } : null,
    }));
    return NextResponse.json({
      donations: formattedDonations,
      pagination: { total, pages: Math.ceil(total / limit), page, limit },
    });
  } catch (error) {
    console.error("Error fetching donations:", error);
    return NextResponse.json(
      { error: "Failed to fetch donations" },
      { status: 500 }
    );
  }
}

// POST /api/donations - Create a new donation
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    const body = await request.json();
    const forwardedFor = request.headers.get("x-forwarded-for");
    const clientIp =
      forwardedFor?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      undefined;
    const userAgent = request.headers.get("user-agent")?.slice(0, 500) || undefined;
    const attribution = sanitizeDonationAttribution({
      ...((body.attribution && typeof body.attribution === "object" && !Array.isArray(body.attribution)
        ? body.attribution
        : {}) as Record<string, unknown>),
      ...(userAgent ? { user_agent: userAgent } : {}),
      ...(clientIp ? { client_ip: clientIp } : {}),
    });

    const {
      items,
      categoryItems,
      impact,
      currency: rawCurrency,
      teamSupport = 0,
      coverFees = false,
      type = "ONE_TIME",
      paymentMethod,
      cardDetails = null,
      referralCode,
      referralId: bodyReferralId,
      locale: donationLocale,
      guest,
    } = body;

    if (isBlockedEmail(session?.user?.email) || isBlockedEmail(guest?.email)) {
      return NextResponse.json({ error: BLOCKED_EMAIL_ERROR }, { status: 403 });
    }

    const hasCampaignItems = items?.length > 0;
    const hasCategoryItems = categoryItems?.length > 0;

    // Validate: need at least one of items or categoryItems
    if ((!hasCampaignItems && !hasCategoryItems) || !rawCurrency || !paymentMethod) {
      return NextResponse.json(
        { error: "Items or categoryItems, currency, and payment method are required" },
        { status: 400 }
      );
    }

    // The currency selector starts every new visitor on the pseudo-code "DEFAULT"
    // (components/CurrencySelector.tsx), and the dialog posts the cookie as it
    // stands. "DEFAULT" is deliberately absent from SUPPORTED_CURRENCY_CODES, so
    // the amount validation added with the payment hardening rejected it outright:
    // from 20 Dec, any donor who had not opened the currency menu and picked a code
    // by hand got `400 Unsupported currency` before reaching a gateway, with the
    // dialog showing only a generic failure. Resolve it to a real code the way
    // every client-side helper already does, before anything validates, stores or
    // charges it.
    const currency = normalizeDonationCurrencyCode(rawCurrency);

    // Impact builder ("make an impact for a child"): the single campaign item
    // targets the builder's hidden backing campaign; the itemised picks are
    // re-priced from the DB and stored as ImpactDonationLine rows.
    let impactSelection: ResolvedImpactSelection | null = null;
    if (impact != null) {
      try {
        impactSelection = await resolveImpactSelection(impact);
        if (
          hasCategoryItems ||
          items?.length !== 1 ||
          items[0]?.campaignId !== impactSelection.campaignId
        ) {
          throw new ImpactSelectionError("Impact donations must contain exactly the impact item");
        }
        await assertImpactAmountMatches(
          impactSelection,
          Number(items[0].amount),
          normalizeDonationCurrencyCode(currency)
        );
      } catch (e) {
        if (e instanceof ImpactSelectionError) {
          return NextResponse.json({ error: e.message }, { status: e.status });
        }
        throw e;
      }
    }

    // Per-channel switches. Refused HERE, where the order is created, not only hidden in the
    // checkout: the browser is not the security boundary and a bot posts straight to this route.
    // Fail-open — any error leaves every channel open, because closing one is an administrator's
    // decision and never something a fault should arrive at.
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
      .then((m) => m.checkDonationGuard(request, { paymentMethod: String(paymentMethod), userId: session?.user?.id ?? null, email: session?.user?.email ?? guest?.email, phone: guest?.phone, deviceId: (attribution as Record<string, unknown> | undefined)?.session_id }))
      .catch(() => ({ response: null, keys: null }));
    if (donationGuard.response) return donationGuard.response;

    // Resolve donorId — authenticated user or guest upsert
    let donorId: string;
    let donorName: string | null = null;
    /** The number the donor typed, when they typed one: a routing rule can match on it. */
    let donorPhone: string | null = null;
    if (session?.user?.id) {
      donorId = session.user.id;
      donorName = session.user.name ?? null;
    } else if (guest) {
      const guestPhone = guest.phone?.trim() || undefined;
      donorPhone = guestPhone ?? null;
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

    // Calculate totals from both items and categoryItems
    const campaignTotal = hasCampaignItems ? items.reduce((sum: number, item: { amount: number }) => sum + item.amount, 0) : 0;
    const categoryTotal = hasCategoryItems ? categoryItems.reduce((sum: number, item: { amount: number }) => sum + item.amount, 0) : 0;
    const totalAmount = campaignTotal + categoryTotal;
    const fees = (totalAmount + teamSupport) * 0.03;
    const finalTotalAmount = totalAmount + teamSupport + (coverFees ? fees : 0);

    const invalidAmounts = validateDonationInput({
      items,
      categoryItems,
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
      console.error("convertAmountInCurrencyToUsd (donation total):", e);
      return NextResponse.json(
        { error: "Exchange rate unavailable. Please try again in a moment." },
        { status: 503 }
      );
    }

    type CampaignItemIn = {
      campaignId: string;
      amount: number;
      amountUSD?: number;
      shareCount?: number;
    };
    type CategoryItemIn = { categoryId: string; amount: number; amountUSD?: number };

    let campaignItemsResolved: Array<{
      campaignId: string;
      amount: number;
      amountUSD: number;
      shareCount?: number;
    }> = [];
    let categoryItemsResolved: Array<{ categoryId: string; amount: number; amountUSD: number }> = [];

    try {
      if (hasCampaignItems) {
        campaignItemsResolved = await Promise.all(
          (items as CampaignItemIn[]).map(async (item) => ({
            campaignId: item.campaignId,
            amount: item.amount,
            amountUSD: await convertAmountInCurrencyToUsd(item.amount, currencyNorm),
            ...(item.shareCount != null && item.shareCount > 0
              ? { shareCount: Math.floor(item.shareCount) }
              : {}),
          }))
        );
      }
      if (hasCategoryItems) {
        categoryItemsResolved = await Promise.all(
          (categoryItems as CategoryItemIn[]).map(async (item) => ({
            categoryId: item.categoryId,
            amount: item.amount,
            amountUSD: await convertAmountInCurrencyToUsd(item.amount, currencyNorm),
          }))
        );
      }
    } catch (e) {
      console.error("convertAmountInCurrencyToUsd (line items):", e);
      return NextResponse.json(
        { error: "Exchange rate unavailable. Please try again in a moment." },
        { status: 503 }
      );
    }

    // Verify all campaigns exist and are active (if any)
    if (hasCampaignItems) {
      const campaignIds = items.map((item: { campaignId: string }) => item.campaignId);
      const campaigns = await prisma.campaign.findMany({
        where: { id: { in: campaignIds } },
      });
      if (campaigns.length !== new Set(items.map((item: { campaignId: string }) => item.campaignId)).size) {
        return NextResponse.json(
          { error: "One or more campaigns not found" },
          { status: 404 }
        );
      }
      // An impact builder's backing campaign is intentionally inactive (hidden
      // from public lists); the builder's own isActive was checked above.
      if (campaigns.some((c) => !c.isActive && c.id !== impactSelection?.campaignId)) {
        return NextResponse.json(
          { error: "One or more campaigns are not active" },
          { status: 400 }
        );
      }
    }

    // Verify all categories exist (if any)
    if (hasCategoryItems) {
      const categoryIds = categoryItems.map((item: { categoryId: string }) => item.categoryId);
      const categories = await prisma.category.findMany({
        where: { id: { in: categoryIds } },
      });
      if (categories.length !== categoryItems.length) {
        return NextResponse.json(
          { error: "One or more categories not found" },
          { status: 404 }
        );
      }
    }

    // Accept either referralId (MongoDB id) or referralCode (string code); validate and use one.
    let referralId: string | null = null;
    if (bodyReferralId && typeof bodyReferralId === "string" && bodyReferralId.trim()) {
      const ref = await prisma.referral.findUnique({
        where: { id: bodyReferralId.trim() },
        select: { id: true },
      });
      referralId = ref?.id ?? null;
    }
    if (referralId == null) {
      referralId = await resolveReferralId(referralCode);
    }

    const validLocale =
      donationLocale && isValidLocale(String(donationLocale).toLowerCase())
        ? String(donationLocale).toLowerCase()
        : null;

    if (type === "MONTHLY") {
      // Monthly: create Subscription + first Donation (transaction) linked to it.
      // The Stripe invoice.payment_succeeded webhook drives nextBillingDate thereafter;
      // seed it with one month from now so cron filters don't pick the sub up before
      // Stripe has confirmed the first charge.
      const subscription = await prisma.$transaction(async (tx) => {
        const now = new Date();
        const nextBilling = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate()));
        nextBilling.setUTCHours(0, 0, 0, 0);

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
            donorId,
            referralId: referralId ?? undefined,
            nextBillingDate: nextBilling,
            lastBillingDate: new Date(),
            items: hasCampaignItems
              ? {
                  create: campaignItemsResolved.map((item) => ({
                    campaignId: item.campaignId,
                    amount: item.amount,
                    amountUSD: item.amountUSD,
                    ...(item.shareCount != null && item.shareCount > 0
                      ? { shareCount: item.shareCount }
                      : {}),
                  })),
                }
              : undefined,
            categoryItems: hasCategoryItems
              ? {
                  create: categoryItemsResolved.map((item) => ({
                    categoryId: item.categoryId,
                    amount: item.amount,
                    amountUSD: item.amountUSD,
                  })),
                }
              : undefined,
          },
          include: { items: true, categoryItems: true },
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
            attribution: attribution ?? undefined,
            donorCountryCode: donorCountrySnapshot,
            donorId,
            referralId: referralId ?? undefined,
            subscriptionId: sub.id,
            paymentMethod,
            cardDetails: null,
            items: hasCampaignItems
              ? {
                  create: campaignItemsResolved.map((item) => ({
                    campaignId: item.campaignId,
                    amount: item.amount,
                    amountUSD: item.amountUSD,
                    ...(item.shareCount != null && item.shareCount > 0
                      ? { shareCount: item.shareCount }
                      : {}),
                  })),
                }
              : undefined,
            categoryItems: hasCategoryItems
              ? {
                  create: categoryItemsResolved.map((item) => ({
                    categoryId: item.categoryId,
                    amount: item.amount,
                    amountUSD: item.amountUSD,
                  })),
                }
              : undefined,
            impactLines: impactSelection
              ? {
                  create: impactLinesCreateData(impactSelection).map((l) => ({
                    ...l,
                    subscriptionId: sub.id,
                  })),
                }
              : undefined,
          },
          include: {
            donor: { select: { name: true, email: true } },
            items: { include: { campaign: { select: { title: true } } } },
            categoryItems: { include: { category: { select: { name: true } } } },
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

      const d = subscription.donation;
      const actorRole = session?.user?.role ?? "DONOR";
      await writeAuditLog({
        actorId: donorId,
        actorName: donorName,
        actorRole,
        action: "DONATION_MONTHLY_CHECKOUT_START",
        messageAr: `${donorName ?? "متبرع"} بدأ عملية دفع اشتراك شهري (≈ ${donationTotalUsd.toFixed(0)} USD لكل دورة)`,
        entityType: "Donation",
        entityId: d.id,
        metadata: { amountUSD: donationTotalUsd, status: "PENDING", provider: "PAYFOR" },
        stream: auditStreamForRole(actorRole),
      });

      return grantDonationView(NextResponse.json({
        success: true,
        subscription: subscription.subscription,
        donation: subscription.donation,
        failToken: mintDonationFailToken(subscription.donation.id),
      }), subscription.donation.id);
    }

    // One-time: create a single Donation (transaction) only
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
          attribution: attribution ?? undefined,
          donorCountryCode: donorCountrySnapshot,
          donorId,
          referralId: referralId ?? undefined,
          paymentMethod,
          cardDetails: null,
          items: hasCampaignItems
            ? {
                create: campaignItemsResolved.map((item) => ({
                  campaignId: item.campaignId,
                  amount: item.amount,
                  amountUSD: item.amountUSD,
                  ...(item.shareCount != null && item.shareCount > 0
                    ? { shareCount: item.shareCount }
                    : {}),
                })),
              }
            : undefined,
          categoryItems: hasCategoryItems
            ? {
                create: categoryItemsResolved.map((item) => ({
                  categoryId: item.categoryId,
                  amount: item.amount,
                  amountUSD: item.amountUSD,
                })),
              }
            : undefined,
          impactLines: impactSelection
            ? { create: impactLinesCreateData(impactSelection) }
            : undefined,
        },
        include: {
          donor: { select: { name: true, email: true } },
          items: { include: { campaign: { select: { title: true } } } },
          categoryItems: { include: { category: { select: { name: true } } } },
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
    // Which gateway this donation is actually headed to. The audit line used to say PAYFOR for
    // every one-time donation, including the ones Stripe took — so the log could not be used to
    // answer "which rail did this donor pay on". Fail-safe: a null route logs the gateway this
    // site uses by default, exactly as before.
    const paymentRoute = await resolveNewCardPaymentRoute(request.headers, {
      method: paymentMethod,
      type: "ONE_TIME",
      currency,
      phone: donorPhone ?? undefined,
      userId: donorId,
    }).catch(() => null);
    await writeAuditLog({
      actorId: donorId,
      actorName: donorName,
      actorRole,
      action: "DONATION_ONE_TIME_CHECKOUT_START",
      messageAr: `${donorName ?? "متبرع"} بدأ عملية دفع تبرع لمرة واحدة (≈ ${donationTotalUsd.toFixed(0)} USD)`,
      entityType: "Donation",
      entityId: donation.id,
      metadata: {
        amountUSD: donationTotalUsd,
        status: "PENDING",
        provider: paymentRoute?.gateway ?? "PAYFOR",
        ...(paymentRoute && paymentRoute.reason !== "DEFAULT"
          ? { routingReason: paymentRoute.reason, ...(paymentRoute.ruleCountry ? { routingCountry: paymentRoute.ruleCountry } : {}) }
          : {}),
      },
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