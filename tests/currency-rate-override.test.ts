import test from "node:test";
import assert from "node:assert/strict";

import { applyRateOverrides, convertAmountInCurrencyToTry } from "../lib/exchange/rates-service";

/**
 * The association fixes the dollar-to-lira rate by hand (26 Dec 2026): the
 * mid-market rate is not what reaches the bank once the gateway's exchange
 * spread and the card fee are taken, so the lira price is set above the market.
 * Applied where rates are loaded, so display, charge and the stored USD figure
 * all use one number.
 */

const LIVE = { USD: 1, TRY: 51.39, EUR: 0.93, SAR: 3.75 };

test("a fixed rate replaces the market rate for that currency alone", () => {
  const out = applyRateOverrides(LIVE, { TRY: 55 });
  assert.equal(out.TRY, 55);
  assert.equal(out.EUR, 0.93);
  assert.equal(out.SAR, 3.75);
  assert.equal(out.USD, 1);
});

test("no fixed rates means the market rate, untouched", () => {
  assert.deepEqual(applyRateOverrides(LIVE, {}), LIVE);
});

test("the currency code is matched however it was typed", () => {
  assert.equal(applyRateOverrides(LIVE, { try: 55 } as Record<string, number>).TRY, 55);
});

test("a rate of zero or less is ignored, never applied", () => {
  // Downstream every conversion divides by the rate: a zero would take the whole
  // site's pricing down, so the market rate stands instead.
  for (const bad of [0, -55, Number.NaN, Infinity]) {
    assert.equal(applyRateOverrides(LIVE, { TRY: bad }).TRY, 51.39, String(bad));
  }
});

test("the fixed rate is what the donor is actually charged", () => {
  const fixed = applyRateOverrides(LIVE, { TRY: 55 });
  // $15 of impact priced for a Turkish donor: 825 lira, not 770.85.
  assert.equal(convertAmountInCurrencyToTry(15, "USD", fixed), 15 * 55);
  // And a lira amount still passes through as itself.
  assert.equal(convertAmountInCurrencyToTry(825, "TRY", fixed), 825);
});

test("a donation in another currency still converts through the fixed lira rate", () => {
  const fixed = applyRateOverrides(LIVE, { TRY: 55 });
  // 0.93 EUR is one dollar, so it must land on the fixed 55 lira.
  assert.equal(convertAmountInCurrencyToTry(0.93, "EUR", fixed), 55);
});
