import test from "node:test";
import assert from "node:assert/strict";

import { validateCurrency, validateDonationInput } from "../lib/donation-input";
import { normalizeDonationCurrencyCode } from "../lib/exchange/convert-amount-in-currency-to-usd";
import { SUPPORTED_CURRENCY_CODES } from "../lib/supported-currencies";

/**
 * On 20 Dec the payment hardening started validating the donation currency, and
 * every donor who had never opened the currency menu stopped being able to give:
 * the selector starts new visitors on the pseudo-code "DEFAULT", the dialog posts
 * the cookie as it stands, and "DEFAULT" is deliberately not a supported currency.
 * They got `400 Unsupported currency` before reaching a gateway, and the dialog
 * showed only a generic failure — so nothing in the dashboard said why.
 *
 * These tests pin both halves of the contract: "DEFAULT" is not a currency, and
 * the donation path must resolve it to one before validating, storing or charging.
 */

test("DEFAULT is not a supported currency — the validator is right to refuse it", () => {
  assert.ok(!SUPPORTED_CURRENCY_CODES.includes("DEFAULT"));
  assert.deepEqual(validateCurrency("DEFAULT"), { error: "Unsupported currency" });
});

test("the selector's pseudo-code resolves to a real, chargeable currency", () => {
  assert.equal(normalizeDonationCurrencyCode("DEFAULT"), "USD");
  assert.equal(normalizeDonationCurrencyCode("default"), "USD");
  assert.equal(normalizeDonationCurrencyCode(""), "USD");
});

test("a real choice is never rewritten — a Turkish donor still gives in lira", () => {
  for (const code of ["TRY", "EUR", "KWD", "SAR", "GBP"]) {
    assert.equal(normalizeDonationCurrencyCode(code), code);
    assert.equal(validateCurrency(code), null);
  }
  assert.equal(normalizeDonationCurrencyCode(" try "), "TRY");
});

test("a donation from a visitor who never picked a currency now passes validation", () => {
  const asRoutesDoNow = normalizeDonationCurrencyCode("DEFAULT");
  assert.equal(
    validateDonationInput({
      items: [{ amount: 100 }],
      teamSupport: 0,
      currency: asRoutesDoNow,
      total: 100,
    }),
    null,
  );
});

test("the raw cookie value still fails, which is why the routes must normalise first", () => {
  assert.deepEqual(
    validateDonationInput({ items: [{ amount: 100 }], teamSupport: 0, currency: "DEFAULT", total: 100 }),
    { error: "Unsupported currency" },
  );
});

test("a currency that is genuinely unsupported is still refused", () => {
  assert.deepEqual(validateCurrency("XYZ"), { error: "Unsupported currency" });
  assert.deepEqual(validateCurrency(""), { error: "Unsupported currency" });
});

// The cart checkout posts to /api/cart/payment, a different route that never ran the
// currency validation — so it accepted "DEFAULT" and stored it on the donation. The
// row then went to a gateway with a currency that does not exist: Stripe was handed
// "default", and the lira conversion threw because no DEFAULT rate exists.
import { convertAmountInCurrencyToTry } from "../lib/exchange/rates-service";

const RATES = { USD: 1, TRY: 51.39, EUR: 0.93 };

test("the lira conversion resolves the pseudo-code instead of throwing", () => {
  assert.equal(convertAmountInCurrencyToTry(100, "DEFAULT", RATES), 100 * 51.39);
  assert.equal(convertAmountInCurrencyToTry(100, "", RATES), 100 * 51.39);
});

test("a real currency still converts by its own rate, and lira passes through", () => {
  assert.equal(convertAmountInCurrencyToTry(100, "TRY", RATES), 100);
  assert.equal(convertAmountInCurrencyToTry(93, "EUR", RATES), (93 / 0.93) * 51.39);
});

test("a currency with no rate still throws — the guard is not weakened", () => {
  assert.throws(() => convertAmountInCurrencyToTry(100, "XYZ", RATES), /Missing USD-base rate/);
});

// /api/cart/payment summed item amounts straight from the request body: the payment
// hardening added validateDonationInput to the other donation routes and missed this
// one. Verified against production — it accepted an item with amount 0 and created
// the donation. DonationItem rows move a campaign's public progress, so this is the
// same hole that check was written to close.
test("cart totals: the amounts a cart posts are held to the same rules", () => {
  const cart = (items: unknown, total: number) =>
    validateDonationInput({ items, teamSupport: 0, currency: "USD", total });

  assert.deepEqual(cart([{ amount: 0 }], 0)?.error?.startsWith("Invalid campaign item amount"), true);
  assert.deepEqual(cart([{ amount: -50 }], -50)?.error?.startsWith("Invalid campaign item amount"), true);
  assert.deepEqual(cart([{ amount: "100" }], 100)?.error?.startsWith("Invalid campaign item amount"), true);
  assert.deepEqual(cart([{ amount: Number.NaN }], 0)?.error?.startsWith("Invalid campaign item amount"), true);
  // A real cart still goes through untouched.
  assert.equal(cart([{ amount: 100 }, { amount: 50 }], 150), null);
});
