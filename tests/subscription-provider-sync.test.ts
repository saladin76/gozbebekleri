import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  expectedLocalStatusFor,
  needsProviderCall,
  planRail,
  stripeSubscriptionIdOf,
} from "../lib/donations/subscription-provider-rules";

/**
 * The defect: `PATCH /api/admin/subscriptions/[id]` wrote `Subscription.status` and nothing else.
 * There was no `stripe.subscriptions.cancel` anywhere in this codebase. So a plan an administrator
 * marked CANCELLED kept being charged by Stripe every month — the donor had asked to stop, had
 * been told it was stopped, and the money kept leaving their account.
 *
 * These tests pin the ordering that fixes it, and the route's own shape, because the fix is only
 * worth anything if the provider call happens BEFORE the database write and a failure stops it.
 */

const stripePlan = { id: "p1", payforToken: "sub_123" };
const orphanPlan = { id: "p2", payforToken: null, stripeSubscriptionId: null };

test("the Stripe id is read from the field that actually holds it", () => {
  // `payforToken` is historically misnamed: PayFor recurring was never built, and
  // app/api/stripe/subscribe/route.ts writes the Stripe subscription id into it.
  assert.equal(stripeSubscriptionIdOf({ id: "p", payforToken: "sub_123" }), "sub_123");
  assert.equal(stripeSubscriptionIdOf({ id: "p", stripeSubscriptionId: "sub_new" }), "sub_new");
  // A future rename must not break this: the new field wins, the old one still works.
  assert.equal(stripeSubscriptionIdOf({ id: "p", stripeSubscriptionId: "sub_new", payforToken: "sub_old" }), "sub_new");
});

test("a blank or missing id is not mistaken for a subscription", () => {
  for (const value of [null, undefined, "", "   "]) {
    assert.equal(stripeSubscriptionIdOf({ id: "p", payforToken: value }), null, JSON.stringify(value));
  }
  assert.equal(planRail(orphanPlan), "NONE");
  assert.equal(planRail(stripePlan), "STRIPE");
});

test("a status change on a Stripe plan always needs Stripe told", () => {
  assert.equal(needsProviderCall(stripePlan, "CANCELLED", "ACTIVE"), true);
  assert.equal(needsProviderCall(stripePlan, "PAUSED", "ACTIVE"), true);
  assert.equal(needsProviderCall(stripePlan, "ACTIVE", "PAUSED"), true);
});

test("nothing is called when the status is unchanged, or when nothing is billing the plan", () => {
  assert.equal(needsProviderCall(stripePlan, "CANCELLED", "CANCELLED"), false);
  // Checkout never completed, so there is no subscription to cancel and the row is all there is.
  assert.equal(needsProviderCall(orphanPlan, "CANCELLED", "ACTIVE"), false);
});

test("Stripe's own statuses map onto the local ones", () => {
  assert.equal(expectedLocalStatusFor("canceled", false), "CANCELLED");
  assert.equal(expectedLocalStatusFor("incomplete_expired", false), "CANCELLED");
  assert.equal(expectedLocalStatusFor("active", true), "PAUSED");
  assert.equal(expectedLocalStatusFor("active", false), "ACTIVE");
  assert.equal(expectedLocalStatusFor("trialing", false), "ACTIVE");
  // Past due is still a live agreement: Stripe is retrying, the donor has not left.
  assert.equal(expectedLocalStatusFor("past_due", false), "ACTIVE");
  // A cancelled plan is cancelled whether or not collection was also paused.
  assert.equal(expectedLocalStatusFor("canceled", true), "CANCELLED");
});

test("a status nobody can map is left undecided rather than guessed", () => {
  // Guessing here would let a reconcile write a wrong local status with full confidence.
  for (const status of ["incomplete", "unpaid", "paused", "whatever"]) {
    assert.equal(expectedLocalStatusFor(status, false), null, status);
  }
});

const ROUTE = readFileSync(
  new URL("../app/api/admin/subscriptions/[id]/route.ts", import.meta.url),
  "utf8",
);

test("the route calls Stripe BEFORE it writes the row", () => {
  const providerCall = ROUTE.indexOf("applyPlanStatusAtProvider");
  const dbWrite = ROUTE.indexOf("prisma.subscription.update");
  assert.ok(providerCall > 0, "the route applies the change at the provider");
  assert.ok(dbWrite > 0, "the route still writes the row");
  assert.ok(providerCall < dbWrite, "the provider call must come first, or the row can lie");
});

test("a Stripe failure stops the write instead of being swallowed", () => {
  // The whole point: if Stripe refuses, the row must NOT say CANCELLED. An error on the admin's
  // screen is visible; a charge the donor did not want is not.
  const between = ROUTE.slice(ROUTE.indexOf("applyPlanStatusAtProvider"), ROUTE.indexOf("prisma.subscription.update"));
  assert.match(between, /ProviderSyncError/);
  assert.match(between, /return NextResponse\.json/, "the failure returns, rather than falling through");
  assert.doesNotMatch(between, /catch\s*\{\s*\}/, "no empty catch");
});

test("the drift audit exists and is read-only unless explicitly told otherwise", () => {
  // The fix stops new drift; it cannot undo the plans cancelled before it shipped, which are
  // still charging donors right now.
  const script = readFileSync(new URL("../scripts/audit-subscription-drift.ts", import.meta.url), "utf8");
  assert.match(script, /--cancel-live/);
  assert.match(script, /readOnly: !CANCEL_LIVE/);
  // PAUSED is reversible and the right behaviour is a judgement; the sweep must never touch it.
  assert.match(script, /plan\.status === "CANCELLED"/);
});

// ── The donor's own pause button ─────────────────────────────────────────────
// It wrote PAUSED in our database and told the donor so, while Stripe kept charging.

test("a donor may pause and resume, but only the association cancels", async () => {
  const { donorPlanChangeRefusal } = await import("../lib/donations/subscription-provider-rules");
  assert.equal(donorPlanChangeRefusal("ACTIVE", "PAUSED"), null);
  assert.equal(donorPlanChangeRefusal("PAUSED", "ACTIVE"), null);
  assert.ok(donorPlanChangeRefusal("ACTIVE", "CANCELLED"));
  assert.ok(donorPlanChangeRefusal("CANCELLED", "ACTIVE"));
});

test("the donor route tells Stripe before it writes our row", async () => {
  const { readFileSync } = await import("node:fs");
  const route = readFileSync("app/api/donations/[id]/route.ts", "utf8");
  const stripeCall = route.indexOf("await applyPlanStatusAtProvider(sub");
  assert.ok(stripeCall > 0 && stripeCall < route.indexOf("await prisma.subscription.update("));
});
