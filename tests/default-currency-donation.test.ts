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
