/**
 * Pure rules for recurring plans and their payment provider — no Stripe SDK, so they can be
 * unit-tested. The Stripe calls live in `subscription-provider-control.ts`, which re-exports these.
 *
 * Ported from minberiaksa, minus its Albaraka and PayPal rails: recurring giving here is owned
 * entirely by Stripe (`app/api/cron/monthly-billing/route.ts` records why the local scheduler was
 * disabled), so a plan either has a Stripe subscription behind it or has nothing billing it at all.
 */

export type PlanStatus = "ACTIVE" | "PAUSED" | "CANCELLED";
export type PlanRail = "STRIPE" | "NONE";

export interface PlanProviderFields {
  id: string;
  provider?: string | null;
  stripeSubscriptionId?: string | null;
  /**
   * Historically misnamed: this is where the **Stripe** subscription id is written
   * (`app/api/stripe/subscribe/route.ts`), and it is what the Stripe webhook looks a plan up by.
   * PayFor recurring was never built. Both fields are read so a renamed future still works.
   */
  payforToken?: string | null;
}

/** The Stripe subscription id behind a plan, or null when checkout never completed. */
export function stripeSubscriptionIdOf(plan: PlanProviderFields): string | null {
  const id = plan.stripeSubscriptionId ?? plan.payforToken ?? null;
  return typeof id === "string" && id.trim() ? id.trim() : null;
}

/** Which rail bills this plan. */
export function planRail(plan: PlanProviderFields): PlanRail {
  return stripeSubscriptionIdOf(plan) ? "STRIPE" : "NONE";
}

/** Map Stripe's view of a plan onto the local status it should have; null when not decidable. */
export function expectedLocalStatusFor(providerStatus: string, paused: boolean): PlanStatus | null {
  if (providerStatus === "canceled" || providerStatus === "incomplete_expired") return "CANCELLED";
  if (paused) return "PAUSED";
  if (providerStatus === "active" || providerStatus === "trialing" || providerStatus === "past_due") return "ACTIVE";
  return null;
}

/**
 * Whether a local status change needs the provider told first.
 *
 * Every one of them does, on the Stripe rail: the whole defect this fixes is that the local row
 * was written and Stripe was not. This exists so the rule is stated once and testable, rather
 * than being an `if` inside a route that the next route forgets.
 */
export function needsProviderCall(plan: PlanProviderFields, next: PlanStatus, current: string): boolean {
  if (planRail(plan) !== "STRIPE") return false;
  return next !== current;
}

/**
 * What a donor may not do to their own plan. Cancelling is the association's job: donors pause or
 * resume, and ask for a cancellation. Returns the reason, or null when the change is allowed.
 */
export function donorPlanChangeRefusal(current: string, next: string): string | null {
  if (next === "CANCELLED") return "Only the association can cancel a subscription";
  if (current === "CANCELLED") return "This subscription is cancelled; please start a new one";
  return null;
}
