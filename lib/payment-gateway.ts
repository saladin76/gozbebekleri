/**
 * Which gateway a given donation is charged through.
 *
 * Two rails exist here (minberiaksa, where this came from, has three — it also runs Albaraka):
 *   - PAYFOR — Ziraat Katılım 3D Secure. One-time card donations, in every currency, while the
 *     admin switch `GlobalSettings.payforEnabled` is on.
 *   - STRIPE — everything else: recurring plans, and every one-time donation once PayFor is off
 *     or has already failed and handed the donor a PaymentIntent to retry with.
 *
 * ## This function reproduces today's behaviour exactly
 *
 * Before this module the choice lived in one expression in `DonationDialog`:
 *
 *     const use3D = payforEnabled && donationType === "ONE_TIME" && !fallbackClientSecret;
 *
 * With `mainGateway` left at its default of PAYFOR, `resolveGateway` returns PAYFOR for exactly
 * the inputs that expression made true, and STRIPE for every other. `tests/payment-routing.test.ts`
 * enumerates the whole input space and asserts that, so the routing engine built on top of this
 * starts from a baseline that cannot have moved. Nothing changes for a donor until an
 * administrator pins one or writes a country rule.
 *
 * Note the difference from minberiaksa deliberately: there PayFor takes one-time **TRY** donations
 * only, because Albaraka handles the rest. Here PayFor takes one-time donations in any currency,
 * which is what this site already does. Copying their currency condition would have silently moved
 * every non-TRY donation to Stripe.
 */

/** Gateway an administrator can nominate as the main one. */
export type MainGateway = "PAYFOR" | "STRIPE";

/** Gateway actually used to charge a specific donation. */
export type ResolvedGateway = "PAYFOR" | "STRIPE";

export const MAIN_GATEWAYS: readonly MainGateway[] = ["PAYFOR", "STRIPE"] as const;

export function isMainGateway(value: unknown): value is MainGateway {
  return value === "PAYFOR" || value === "STRIPE";
}

/**
 * Normalises anything stored or received into a valid main gateway.
 *
 * The default is PAYFOR, not Stripe: an unset field has to mean "carry on as before", and before
 * this setting existed one-time card donations went to PayFor.
 */
export function parseMainGateway(value: unknown): MainGateway {
  return isMainGateway(value) ? value : "PAYFOR";
}

export type DonationCadence = "ONE_TIME" | "DAILY" | "FRIDAY" | "MONTHLY";

export type GatewayResolutionInput = {
  mainGateway: MainGateway;
  /** `GlobalSettings.payforEnabled` — the admin kill switch. */
  payforEnabled: boolean;
  /** Recurring plans are Stripe-only; `ONE_TIME` is the only cadence eligible for PayFor. */
  donationType?: DonationCadence | null;
  /**
   * Set once PayFor has already failed and the donor was handed a Stripe PaymentIntent to retry
   * with (`lib/payments/payfor-stripe-fallback.ts`). That forces Stripe for the rest of the attempt
   * — switching back mid-attempt would charge the donor on a rail they have already left.
   */
  forceStripe?: boolean;
};

export function resolveGateway({
  mainGateway,
  payforEnabled,
  donationType = "ONE_TIME",
  forceStripe = false,
}: GatewayResolutionInput): ResolvedGateway {
  if (forceStripe) return "STRIPE";
  if (donationType && donationType !== "ONE_TIME") return "STRIPE";
  if (mainGateway === "STRIPE") return "STRIPE";
  // The main gateway can never point at a disabled rail.
  return payforEnabled ? "PAYFOR" : "STRIPE";
}

/** Lower-case name the analytics and pixel layer already uses. */
export function gatewayAnalyticsName(gateway: ResolvedGateway): "payfor" | "stripe" {
  return gateway === "PAYFOR" ? "payfor" : "stripe";
}

/** True when the gateway needs the card inputs rendered on our own checkout step. */
export function gatewayUsesOwnCardForm(gateway: ResolvedGateway): boolean {
  return gateway === "PAYFOR";
}
