import assert from "node:assert/strict";
import { test } from "node:test";
import { presetsAtOrAboveMinimum } from "../lib/campaign/preset-minimum";

test("quick-pick amounts below the Stripe minimum are hidden", () => {
  // Default USD numbers shown in TRY with a 53 TRY minimum.
  assert.deepEqual(presetsAtOrAboveMinimum([10, 25, 50, 100, 250, 500], 53), [100, 250, 500]);
});

test("nothing is hidden in USD or when no minimum applies", () => {
  assert.deepEqual(presetsAtOrAboveMinimum([10, 25, 50], 1), [10, 25, 50]);
  assert.deepEqual(presetsAtOrAboveMinimum([10, 25, 50], Number.NaN), [10, 25, 50]);
});

test("the grid is never emptied", () => {
  assert.deepEqual(presetsAtOrAboveMinimum([10, 25, 50], 5000), [10, 25, 50]);
  assert.deepEqual(presetsAtOrAboveMinimum([], 53), []);
});

test("an amount equal to the minimum stays", () => {
  assert.deepEqual(presetsAtOrAboveMinimum([50, 53, 60], 53), [53, 60]);
});
