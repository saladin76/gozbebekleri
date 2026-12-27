import test from "node:test";
import assert from "node:assert/strict";
import { classifyFailure, describeFailureInArabic, arabicForReason } from "../lib/telegram/failure-reason-ar";

/**
 * `classifyFailure` was split out of `describeFailureInArabic` so an audit can group failures
 * instead of reading one Arabic sentence at a time. These tests pin the behaviour that was there
 * before the split: the same order of signals, and the same refusal to guess at a code whose
 * meaning is not publicly documented.
 */

test("a Stripe decline code is read before anything else", () => {
  const row = {
    provider: "stripe",
    providerRaw: { last_payment_error: { decline_code: "insufficient_funds" } },
    // A PayFor code that says something different must not win over the Stripe one.
    providerProcReturnCode: "54",
    providerErrorMessage: "Your card has expired.",
  };
  const classified = classifyFailure(row);
  assert.equal(classified.reason, "INSUFFICIENT_FUNDS");
  assert.equal(classified.signal, "STRIPE_CODE");
  assert.equal(describeFailureInArabic(row), arabicForReason("INSUFFICIENT_FUNDS"));
});

test("a PayFor ISO code is read when there is no Stripe code", () => {
  const classified = classifyFailure({ provider: "payfor", providerProcReturnCode: "51" });
  assert.equal(classified.reason, "INSUFFICIENT_FUNDS");
  assert.equal(classified.signal, "PAYFOR_CODE");
  assert.equal(classified.bankCode, "51");
});

test("the message is fingerprinted only when no stable code is present", () => {
  const classified = classifyFailure({ providerErrorMessage: "Votre carte a expirée." });
  assert.equal(classified.reason, "EXPIRED_CARD");
  assert.equal(classified.signal, "MESSAGE");
});

test("a specific message beats the generic decline that also matches it", () => {
  // "declined — contact your card issuer" matches both patterns; the specific one must win.
  const classified = classifyFailure({
    providerErrorMessage: "Your card was declined. Please contact your card issuer for more information.",
  });
  assert.equal(classified.reason, "CONTACT_ISSUER");
});

test("PayFor's undocumented codes are never guessed at", () => {
  for (const code of ["V034", "MR15", "MR05"]) {
    const classified = classifyFailure({ providerProcReturnCode: code, providerErrorMessage: "Payment failed" });
    assert.equal(classified.reason, null, `${code} has no public meaning and must stay unclassified`);
    assert.equal(classified.signal, "NONE");
    assert.equal(classified.bankCode, code);
    // The sentence still hands the code to the admin rather than inventing a cause.
    assert.ok(describeFailureInArabic({ providerProcReturnCode: code }).includes(code));
  }
});

test("a row with nothing recorded says so instead of inventing a reason", () => {
  const classified = classifyFailure({});
  assert.equal(classified.reason, null);
  assert.equal(classified.signal, "NONE");
  assert.equal(describeFailureInArabic({}), "فشلت عملية الدفع دون سبب محدد من البنك");
});

test("our own placeholder message is not echoed back as if it explained anything", () => {
  assert.equal(describeFailureInArabic({ providerErrorMessage: "Payment failed" }), "فشلت عملية الدفع دون سبب محدد من البنك");
});

test("the same decline in four languages classifies the same way", () => {
  const messages = [
    "Your card has insufficient funds.",
    "Votre carte ne dispose pas de fonds suffisants.",
    "Ihre Karte hat nicht genug Guthaben.",
    "رصيد البطاقة غير كافٍ لإتمام العملية.",
  ];
  for (const message of messages) {
    assert.equal(classifyFailure({ providerErrorMessage: message }).reason, "INSUFFICIENT_FUNDS", message);
  }
});
