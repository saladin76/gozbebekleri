import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ABANDONED_MARKER,
  abandonedMessage,
  gatewayAlreadyAnswered,
  gatewayLabel,
} from "../lib/donations/failure-label";

// The reconciler asks Stripe about every unconfirmed row, because Stripe is the only gateway it
// can ask. It used to write "abandoned at Stripe" on all of them — so PayFor donations, which
// never went near Stripe, were reported against the wrong gateway. 203 of the last 500 failures
// on the live site read that way.

test("a PayFor donation is never written off as abandoned at Stripe", () => {
  const message = abandonedMessage("PAYFOR");
  assert.ok(message.includes("PayFor"));
  assert.ok(!message.includes("Stripe"), message);
});

test("a Stripe donation still names Stripe", () => {
  assert.ok(abandonedMessage("STRIPE").includes("Stripe"));
});

test("a donation that reached no gateway names none", () => {
  const message = abandonedMessage(null);
  assert.ok(!message.includes("Stripe"));
  assert.ok(!message.includes("PayFor"));
  assert.ok(message.startsWith(ABANDONED_MARKER));
});

test("every message carries the marker that keeps abandonment apart from a decline", () => {
  for (const provider of ["PAYFOR", "STRIPE", null, undefined, "WHATEVER"]) {
    assert.ok(abandonedMessage(provider).startsWith(ABANDONED_MARKER), String(provider));
  }
});

test("an unknown provider is labelled, not guessed at", () => {
  assert.equal(gatewayLabel("WHATEVER"), null);
  assert.equal(gatewayLabel(null), null);
  assert.equal(gatewayLabel(undefined), null);
  assert.equal(gatewayLabel("PAYFOR"), "PayFor");
  assert.equal(gatewayLabel("STRIPE"), "Stripe");
});

// The PayFor callbacks record the bank's return code WITHOUT marking the row FAILED, so the
// Stripe retry can still rescue it. Those rows age out in the reconciler, and overwriting them
// destroys the only evidence of why the card was refused.

test("a bank return code counts as an answer worth keeping", () => {
  assert.equal(gatewayAlreadyAnswered({ providerProcReturnCode: "51" }), true);
  assert.equal(gatewayAlreadyAnswered({ providerProcReturnCode: "V034" }), true);
});

test("a gateway message counts as an answer even with no code", () => {
  assert.equal(
    gatewayAlreadyAnswered({ providerErrorMessage: "Your card has insufficient funds." }),
    true,
  );
});

test("a donation no gateway ever answered about is a true abandonment", () => {
  assert.equal(gatewayAlreadyAnswered({}), false);
  assert.equal(gatewayAlreadyAnswered({ providerProcReturnCode: null }), false);
  assert.equal(
    gatewayAlreadyAnswered({ providerProcReturnCode: null, providerErrorMessage: null }),
    false,
  );
});

test("whitespace is not an answer", () => {
  assert.equal(gatewayAlreadyAnswered({ providerProcReturnCode: "   " }), false);
  assert.equal(gatewayAlreadyAnswered({ providerErrorMessage: "\n" }), false);
});

test("code \"00\" is an answer — a falsy-looking code must not read as silence", () => {
  // "00" is PayFor's approval code. It is truthy as a string, but a `Number(code)` or a bare
  // truthiness test would drop it, and an approved payment written off as abandoned is money lost.
  assert.equal(gatewayAlreadyAnswered({ providerProcReturnCode: "00" }), true);
});

// ── Repairing what the old reconciler overwrote ──────────────────────────────
// Only `providerErrorMessage` was overwritten; the return code and the raw response survived.

import { messageFromRaw, repairedMessage } from "../lib/donations/repair-failure-labels";

test("the bank's own sentence is recovered from the stored response", () => {
  assert.equal(
    messageFromRaw({ ErrorMessage: "Yetersiz bakiye" }),
    "Yetersiz bakiye",
  );
  assert.equal(messageFromRaw({ errorMessage: "  spaced  " }), "spaced");
  assert.equal(messageFromRaw({ ErrMsg: "short form" }), "short form");
});

test("a response with no usable sentence yields none rather than a guess", () => {
  assert.equal(messageFromRaw(null), null);
  assert.equal(messageFromRaw(undefined), null);
  assert.equal(messageFromRaw("a string"), null);
  assert.equal(messageFromRaw([{ ErrorMessage: "in an array" }]), null);
  assert.equal(messageFromRaw({ ErrorMessage: "   " }), null);
  assert.equal(messageFromRaw({ SomethingElse: "no" }), null);
});

test("a recovered sentence is capped so one bad response cannot flood the field", () => {
  const long = messageFromRaw({ ErrorMessage: "x".repeat(900) });
  assert.equal(long?.length, 500);
});

test("the repaired message always carries the code, sentence or not", () => {
  assert.ok(repairedMessage("51", { ErrorMessage: "Yetersiz bakiye" }).includes("51"));
  assert.ok(repairedMessage("V034", null).includes("V034"));
});

test("the repaired message never names a gateway", () => {
  // The whole defect was a message naming the wrong one; a repair must not repeat it.
  for (const raw of [null, { ErrorMessage: "Declined" }, {}]) {
    const message = repairedMessage("05", raw);
    assert.ok(!message.includes("Stripe"), message);
    assert.ok(!message.includes("PayFor"), message);
    assert.ok(!message.includes(ABANDONED_MARKER), message);
  }
});

test("a repaired message is stable — running the repair twice changes nothing the second time", () => {
  // The route is called repeatedly until it reports nothing remaining, so each pass must be
  // idempotent: a row already carrying its bank answer no longer starts with the marker and
  // drops out of the query, and a relabelled row keeps the marker but already matches.
  const once = repairedMessage("V034", { ErrorMessage: "3D doğrulama başarısız" });
  const twice = repairedMessage("V034", { ErrorMessage: "3D doğrulama başarısız" });
  assert.equal(once, twice);
  assert.ok(!once.startsWith(ABANDONED_MARKER));

  const relabelled = abandonedMessage("PAYFOR");
  assert.equal(abandonedMessage("PAYFOR"), relabelled);
  assert.ok(relabelled.startsWith(ABANDONED_MARKER));
});
