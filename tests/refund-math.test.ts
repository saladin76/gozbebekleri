import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { refundStep } from "../lib/payments/refund-math";

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

test("a full refund keeps nothing", () => {
  assert.deepEqual(refundStep(100, null, 1), { full: true, keep: 0, refundedAmount: 100 });
});

test("partial refunds compose to what was really kept", () => {
  const first = refundStep(100, null, 0.25)!;
  const second = refundStep(100, first.refundedAmount, 0.5)!;
  near(100 * first.keep * second.keep, 50);
  const last = refundStep(100, second.refundedAmount, 1)!;
  assert.equal(last.full, true);
});

test("a repeated, older or meaningless event changes nothing", () => {
  assert.equal(refundStep(100, 50, 0.5), null);
  assert.equal(refundStep(100, 50, 0.25), null);
  assert.equal(refundStep(100, 100, 1), null);
  assert.equal(refundStep(100, 0, 0), null);
  assert.equal(refundStep(0, 0, 1), null);
  assert.equal(refundStep(100, 0, Number.NaN), null);
});

test("a dispute on top of a refund never takes more than the whole donation", () => {
  assert.equal(refundStep(100, 30, 1.3)!.refundedAmount, 100);
});

test("a refund is matched by the stored payment, never by the donation id in its metadata", () => {
  const source = readFileSync("lib/payments/refunds.ts", "utf8");
  assert.ok(!/metadata\??\.donationId/.test(source));
});

test("Stripe's refund and dispute events are handled", () => {
  const hook = readFileSync("app/api/stripe/webhook/route.ts", "utf8");
  for (const event of ["charge.refunded", "charge.dispute.created", "charge.dispute.closed"]) assert.ok(hook.includes(`case "${event}"`), event);
});
