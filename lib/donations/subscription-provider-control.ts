import Stripe from "stripe";

/**
 * Applies a recurring plan's status change at Stripe, BEFORE the database is touched.
 *
 * ## The defect this fixes
 *
 * `PATCH /api/admin/subscriptions/[id]` wrote `Subscription.status` and nothing else. There was no
 * call to `stripe.subscriptions.cancel` anywhere in this codebase — not in the dashboard, not in a
 * donor-facing route, nowhere. So a plan an administrator marked CANCELLED **kept being charged by
 * Stripe every month**: the donor had asked to stop, had been told it was stopped, and the money
 * kept leaving their account. The Stripe → database direction existed (the webhook); the database
 * → Stripe direction did not.
 *
 * ## Contract
 *
 *   - The caller calls this FIRST. If it throws, the caller must NOT update the database and must
 *     report the failure. A row that says CANCELLED while Stripe is still charging is worse than
 *     an error message on the admin's screen — the error is visible, the charge is not.
 *   - On success the caller writes the local status; the Stripe webhook later reconciles to the
 *     same state, so the two agree by two independent routes.
 *
 * ## Rails
 *
 *   - STRIPE: cancel → `subscriptions.cancel` (immediate, no further invoices)
 *             pause  → `pause_collection: { behavior: "void" }` (invoices voided, not deferred —
 *                      a donor who pauses must not be handed a stack of back-invoices on resume)
 *             resume → `pause_collection` cleared
 *   - NONE:   no Stripe id was ever recorded, so checkout never completed. Nothing is billing it;
 *             the local status is all there is.
 */

import {
  expectedLocalStatusFor,
  planRail,
  stripeSubscriptionIdOf,
  type PlanProviderFields,
  type PlanRail,
  type PlanStatus,
} from "./subscription-provider-rules";

export { expectedLocalStatusFor, planRail, stripeSubscriptionIdOf };
export type { PlanProviderFields, PlanStatus };

export interface ProviderResult {
  rail: PlanRail;
  stripeSubscriptionId?: string;
  /** Stripe's own status after the call, e.g. "active", "canceled". */
  providerStatus?: string;
  /** Whether Stripe collection is paused after the call. */
  providerPaused?: boolean;
}

export class ProviderSyncError extends Error {
  constructor(
    public code: "STRIPE_NOT_CONFIGURED" | "STRIPE_ALREADY_CANCELLED" | "STRIPE_CALL_FAILED",
    message: string,
    public httpStatus: number,
  ) {
    super(message);
    this.name = "ProviderSyncError";
  }
}

let stripeClient: Stripe | null = null;
function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new ProviderSyncError(
      "STRIPE_NOT_CONFIGURED",
      "Stripe is not configured on the server, so the plan cannot be changed at the provider.",
      503,
    );
  }
  if (!stripeClient) {
    stripeClient = new Stripe(key, { apiVersion: "2026-03-25.dahlia" });
  }
  return stripeClient;
}

export interface ProviderStateCheck {
  rail: PlanRail;
  localStatus: string;
  /** Stripe's status, or null when the plan has no Stripe subscription behind it. */
  providerStatus: string | null;
  providerPaused: boolean | null;
  /** The local status the provider state corresponds to, or null when unknowable. */
  expectedLocalStatus: PlanStatus | null;
  inSync: boolean;
  error?: string;
}

/**
 * Read-only comparison of the local status with Stripe's. Lets the dashboard show a plan that has
 * drifted instead of silently trusting either side — and after this fix ships, the plans that
 * drifted BEFORE it are still out there, cancelled locally and live at Stripe.
 */
export async function checkPlanProviderState(
  plan: PlanProviderFields & { status: string },
): Promise<ProviderStateCheck> {
  const rail = planRail(plan);
  if (rail !== "STRIPE") {
    return {
      rail,
      localStatus: plan.status,
      providerStatus: null,
      providerPaused: null,
      expectedLocalStatus: null,
      inSync: true,
    };
  }
  try {
    const subscription = await stripe().subscriptions.retrieve(stripeSubscriptionIdOf(plan)!);
    const paused = Boolean(subscription.pause_collection);
    const expected = expectedLocalStatusFor(subscription.status, paused);
    return {
      rail,
      localStatus: plan.status,
      providerStatus: subscription.status,
      providerPaused: paused,
      expectedLocalStatus: expected,
      inSync: expected === null ? true : expected === plan.status,
    };
  } catch (error) {
    return {
      rail,
      localStatus: plan.status,
      providerStatus: null,
      providerPaused: null,
      expectedLocalStatus: null,
      inSync: false,
      error:
        error instanceof ProviderSyncError
          ? error.message
          : `Could not read the plan from Stripe: ${(error as Error).message}`,
    };
  }
}

export async function applyPlanStatusAtProvider(
  plan: PlanProviderFields,
  next: PlanStatus,
): Promise<ProviderResult> {
  const rail = planRail(plan);
  if (rail !== "STRIPE") return { rail };

  const stripeId = stripeSubscriptionIdOf(plan)!;
  const client = stripe();

  let current: Stripe.Subscription;
  try {
    current = await client.subscriptions.retrieve(stripeId);
  } catch (error) {
    throw new ProviderSyncError(
      "STRIPE_CALL_FAILED",
      `Could not read the plan from Stripe: ${(error as Error).message}`,
      502,
    );
  }

  if (current.status === "canceled" || current.status === "incomplete_expired") {
    // Cancelling something Stripe has already cancelled is the state the caller wanted, so the
    // local row may be written. Reactivating one is not possible — Stripe will not revive it.
    if (next === "CANCELLED") {
      return { rail, stripeSubscriptionId: stripeId, providerStatus: current.status, providerPaused: false };
    }
    throw new ProviderSyncError(
      "STRIPE_ALREADY_CANCELLED",
      "This plan is already cancelled in Stripe and cannot be reactivated. The donor must start a new plan.",
      409,
    );
  }

  try {
    let updated: Stripe.Subscription;
    if (next === "CANCELLED") {
      updated = await client.subscriptions.cancel(stripeId);
    } else if (next === "PAUSED") {
      updated = await client.subscriptions.update(stripeId, { pause_collection: { behavior: "void" } });
    } else {
      updated = await client.subscriptions.update(stripeId, { pause_collection: "" });
    }
    return {
      rail,
      stripeSubscriptionId: stripeId,
      providerStatus: updated.status,
      providerPaused: Boolean(updated.pause_collection),
    };
  } catch (error) {
    throw new ProviderSyncError("STRIPE_CALL_FAILED", `Stripe refused the change: ${(error as Error).message}`, 502);
  }
}
