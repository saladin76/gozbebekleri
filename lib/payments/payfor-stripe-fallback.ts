import { after } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { dispatchDonationPaid } from "@/lib/events/dispatch";
import { markDonationFailedFinal, markDonationPaidByStripeIntent } from "@/lib/payments/donation-outcome";

/**
 * What happens when PayFor does not take a one-time card payment.
 *
 *   1. PayFor (3D Secure), any currency — PayFor initiate converts to TRY.
 *   2. PayFor fails → the donation is closed FAILED and the donor lands on
 *      /donation-failed, where they can retry through Stripe Checkout.
 *
 * The donor re-enters the card there, on Stripe's own page. The server never holds it.
 * See handlePayForFailure for why there is no automatic re-charge and must not be one.
 *
 * Monthly donations are Stripe-only and never come through here (PayFor has no
 * recurring billing).
 */

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-03-25.dahlia",
});

type Urls = { success: string; failed: string; returnUrl: string };

function urlsFor(origin: string, locale: string, donationId: string): Urls {
  const id = encodeURIComponent(donationId);
  const loc = encodeURIComponent(locale);
  return {
    success: `${origin}/${loc}/success/${id}`,
    failed: `${origin}/${loc}/donation-failed?donationId=${id}`,
    returnUrl: `${origin}/api/stripe/fallback/return?donationId=${id}&locale=${loc}`,
  };
}

function combinedFailureMessage(payforError: string | null | undefined, stripeError: string): string {
  return payforError ? `PayFor: ${payforError} | Stripe: ${stripeError}` : `Stripe: ${stripeError}`;
}

/**
 * Turn a fallback PaymentIntent's state into where the browser goes next,
 * crediting or failing the donation as needed. Shared by the PayFor callbacks
 * and the Stripe 3DS return route.
 */
export async function resolveFallbackIntent(
  donationId: string,
  intent: Stripe.PaymentIntent,
  urls: Urls
): Promise<string> {
  if (intent.status === "succeeded") {
    if (await markDonationPaidByStripeIntent(donationId, intent)) {
      after(() => dispatchDonationPaid(donationId));
    }
    return urls.success;
  }
  // Card payments are rarely "processing"; the webhook / reconciler finish them.
  if (intent.status === "processing") return urls.success;

  if (intent.status === "requires_action") {
    const redirect = intent.next_action?.redirect_to_url?.url;
    if (redirect) return redirect; // Stripe's 3D Secure page → back to returnUrl
  }

  const donation = await prisma.donation.findUnique({
    where: { id: donationId },
    select: { providerErrorMessage: true },
  });
  const stripeError = intent.last_payment_error?.message ?? `payment ${intent.status}`;
  await markDonationFailedFinal(donationId, {
    provider: "STRIPE",
    providerOrderId: intent.id,
    errorMessage: combinedFailureMessage(donation?.providerErrorMessage, stripeError),
    raw: intent,
  });
  return urls.failed;
}

/**
 * Called from the PayFor ok/fail callbacks when PayFor did NOT take the payment.
 * The caller has already recorded PayFor's error on the donation (without marking
 * it FAILED). Returns the URL to redirect the browser to.
 *
 * There is no automatic re-charge here, and there must not be one.
 *
 * A server-side retry means keeping the PAN and the CVC long enough to post them to Stripe.
 * Storing a CVC after authorization breaches PCI DSS outright, and this Stripe account has no
 * "raw card data" access, so the call would be refused anyway. The machinery for it was once
 * built — an encrypted, 20-minute card stash — and left wired to nothing, where it read as an
 * unfinished feature rather than an abandoned one. It is gone now, so that no future reader
 * finishes it.
 *
 * The donor retries instead, from /donation-failed: a fresh donation, then Stripe Checkout,
 * where the card is entered on Stripe's own page and never touches this server.
 */
export async function handlePayForFailure(opts: {
  donationId: string;
  locale: string;
  origin: string;
  payforError: string;
  payforRaw?: unknown;
}): Promise<string> {
  const { donationId, locale, origin, payforError } = opts;
  const urls = urlsFor(origin, locale, donationId);

  const donation = await prisma.donation.findUnique({
    where: { id: donationId },
    select: { paidAt: true, provider: true, providerOrderId: true },
  });
  if (donation?.paidAt) return urls.success;
  // A concurrent callback already handed this donation to Stripe — let the
  // return route report Stripe's real state instead of failing it here.
  if (donation?.provider === "STRIPE" && donation.providerOrderId?.startsWith("pi_")) {
    return urls.returnUrl;
  }
  await markDonationFailedFinal(donationId, {
    provider: "PAYFOR",
    errorMessage: payforError,
    ...(opts.payforRaw !== undefined ? { raw: opts.payforRaw } : {}),
  });
  return urls.failed;
}

/** Used by the Stripe 3DS return route. */
export async function resolveFallbackReturn(opts: {
  donationId: string;
  locale: string;
  origin: string;
}): Promise<string> {
  const urls = urlsFor(opts.origin, opts.locale, opts.donationId);
  const donation = await prisma.donation.findUnique({
    where: { id: opts.donationId },
    select: { paidAt: true, providerOrderId: true },
  });
  if (!donation) return urls.failed;
  if (donation.paidAt) return urls.success;
  if (!donation.providerOrderId?.startsWith("pi_")) return urls.failed;

  const intent = await stripe.paymentIntents.retrieve(donation.providerOrderId);
  if (intent.metadata?.donationId !== opts.donationId) return urls.failed;
  // Don't bounce the donor back into 3DS from the return page — if Stripe still
  // wants action after they came back, the attempt is over.
  // Cancel it so it can't complete after we've shown the failure page.
  if (intent.status === "requires_action") {
    try {
      const canceled = await stripe.paymentIntents.cancel(intent.id);
      return resolveFallbackIntent(opts.donationId, canceled, urls);
    } catch {
      return resolveFallbackIntent(opts.donationId, { ...intent, status: "canceled" }, urls);
    }
  }
  return resolveFallbackIntent(opts.donationId, intent, urls);
}
