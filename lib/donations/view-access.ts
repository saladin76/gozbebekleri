import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

/**
 * Who may see the person behind a donation.
 *
 * A donation id travels in URLs, browser history, referrers and analytics, so knowing one proves
 * nothing. It used to be enough to read the donor's name, email, phone, birthdate and city, to
 * download the receipt, and to move the guest's donations onto another account.
 *
 * Most donors are guests with no session, so the browser that creates a donation is handed a
 * signed, HttpOnly cookie for that one donation. It never appears in a URL and nothing is stored
 * in the database. A signed-in owner, or revenue staff, never needs it.
 */
const PREFIX = "donation_view_";
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const OBJECT_ID = /^[a-f\d]{24}$/i;

function sign(donationId: string): string | null {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret || !OBJECT_ID.test(donationId)) return null;
  return createHmac("sha256", secret).update(`donation-view:v1:${donationId.toLowerCase()}`).digest("hex");
}

export function donationViewCookieName(donationId: string): string {
  return `${PREFIX}${donationId.toLowerCase()}`;
}

export function donationViewTokenMatches(donationId: string, presented: unknown): boolean {
  const expected = sign(donationId);
  if (!expected || typeof presented !== "string" || presented.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(presented));
}

/** True when this browser created the donation. */
export function hasDonationViewCookie(request: NextRequest, donationId: string): boolean {
  return donationViewTokenMatches(donationId, request.cookies.get(donationViewCookieName(donationId))?.value);
}

/**
 * Hand the creating browser its cookie. Lax, not Strict: the donor comes back from the bank's own
 * site. Never throws, because a donation must not fail over a cookie.
 */
export function grantDonationView<T extends NextResponse>(response: T, donationId: string | null | undefined): T {
  const token = donationId ? sign(donationId) : null;
  if (donationId && token) {
    response.cookies.set(donationViewCookieName(donationId), token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api",
      maxAge: MAX_AGE_SECONDS,
    });
  }
  return response;
}

/** Never leaves the server, whoever asks: bank payloads, tokens, and the visitor's IP and device. */
export const DONATION_PRIVATE_FIELDS = {
  cardDetails: true,
  accessToken: true,
  providerRaw: true,
  attribution: true,
  bankOperations: true,
  bankOperationLock: true,
  bankOperationsRevision: true,
  bankLastInquiry: true,
  reconciliationLeaseToken: true,
} as const;

type Line = { id: string; amount: number; amountUSD?: number | null };

/**
 * The "browser" viewer created the donation but is not signed in. It gets the name for the thank-you
 * line and no contact details: a guest donation is matched to an existing record by the email or
 * phone that was TYPED, so that record may belong to someone else entirely.
 *
 * What a bare donation id ("public") still shows: enough for the checkout to poll the payment and for the
 * success and failure pages to render, and nothing that identifies a person. `donor.id` stays so a
 * donor who signs in is still offered their donation.
 */
export function publicDonationView<
  I extends Line & { campaignId: string; campaign: unknown },
  C extends Line & { categoryId: string; category: unknown },
>(d: {
  id: string; status: string; paidAt: Date | null; createdAt: Date; amount: number; amountUSD: number | null;
  totalAmount: number; teamSupport: number; coverFees: boolean; fees: number; currency: string;
  paymentMethod: string | null; provider: string | null; providerProcReturnCode: string | null;
  providerTxnResult: string | null; providerErrorMessage: string | null; subscriptionId: string | null;
  donor: { id: string; name?: string | null } | null; items: I[]; categoryItems: C[];
}, viewer: "browser" | "public") {
  return {
    limited: viewer === "public",
    id: d.id, status: d.status, paidAt: d.paidAt, createdAt: d.createdAt,
    amount: d.amount, amountUSD: d.amountUSD, totalAmount: d.totalAmount, teamSupport: d.teamSupport,
    coverFees: d.coverFees, fees: d.fees, currency: d.currency, paymentMethod: d.paymentMethod,
    provider: d.provider, providerProcReturnCode: d.providerProcReturnCode,
    providerTxnResult: d.providerTxnResult, providerErrorMessage: d.providerErrorMessage,
    subscriptionId: d.subscriptionId,
    donor: d.donor ? { id: d.donor.id, ...(viewer === "browser" ? { name: d.donor.name ?? null } : {}) } : null,
    items: d.items.map((i) => ({ id: i.id, campaignId: i.campaignId, amount: i.amount, amountUSD: i.amountUSD, campaign: i.campaign })),
    categoryItems: d.categoryItems.map((i) => ({ id: i.id, categoryId: i.categoryId, amount: i.amount, amountUSD: i.amountUSD, category: i.category })),
  };
}
