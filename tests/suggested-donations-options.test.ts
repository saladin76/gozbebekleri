import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseSuggestedDonations,
  validateSuggestedDonationsBody,
  MAX_IMPACT_OPTIONS,
} from "../lib/campaign/suggested-donations";
import { convertImpactAmount } from "../lib/campaign/impact-options";

// docs/design-integration/README.md §4: saving the plain amounts/byCurrency editor must never
// silently drop an existing `options` (named amounts), and vice versa.

test("parseSuggestedDonations carries options through unchanged", () => {
  const stored = {
    amounts: [10, 25],
    options: [{ amountUSD: 15, label: { ar: "ملابس" }, default: true }],
  };
  const cfg = parseSuggestedDonations(stored);
  assert.deepEqual(cfg.amounts, [10, 25]);
  assert.deepEqual(cfg.options, [{ amountUSD: 15, label: { ar: "ملابس" }, default: true }]);
});

test("parseSuggestedDonations drops malformed option entries instead of throwing", () => {
  const stored = {
    amounts: [10],
    options: [
      { amountUSD: 0, label: "x" }, // non-positive amount
      { amountUSD: 10, label: "" }, // empty label
      { amountUSD: 10, label: { ar: "   " } }, // blank-only label map
      "not-an-object",
      { amountUSD: 20, label: "خيمة" }, // valid
    ],
  };
  const cfg = parseSuggestedDonations(stored);
  assert.deepEqual(cfg.options, [{ amountUSD: 20, label: "خيمة", default: false }]);
});

test("validateSuggestedDonationsBody: editing plain amounts without touching options preserves existing options", () => {
  const existingOptions = [{ amountUSD: 100, label: { ar: "سهم في خيمة" }, default: true }];
  // Admin's plain-amounts editor only ever sends {amounts, byCurrency} — no `options` key.
  const v = validateSuggestedDonationsBody({ amounts: [5, 50], byCurrency: {} }, existingOptions);
  assert.deepEqual(v?.amounts, [5, 50]);
  assert.deepEqual(v?.options, existingOptions);
});

test("validateSuggestedDonationsBody: explicit options in the body are validated and replace existing ones", () => {
  const existingOptions = [{ amountUSD: 100, label: { ar: "قديم" }, default: true }];
  const next = [
    { amountUSD: 15, label: { ar: "ملابس وحذاء" } },
    { amountUSD: 1000, label: { ar: "خيمة كاملة" }, default: true },
  ];
  const v = validateSuggestedDonationsBody({ amounts: [10], options: next }, existingOptions);
  assert.deepEqual(v?.options, [
    { amountUSD: 15, label: { ar: "ملابس وحذاء" }, default: false },
    { amountUSD: 1000, label: { ar: "خيمة كاملة" }, default: true },
  ]);
});

test("validateSuggestedDonationsBody: explicit empty array clears options intentionally", () => {
  const existingOptions = [{ amountUSD: 100, label: { ar: "قديم" } }];
  const v = validateSuggestedDonationsBody({ amounts: [10], options: [] }, existingOptions);
  assert.deepEqual(v?.options, []);
});

test("validateSuggestedDonationsBody: rejects a named amount with no positive USD value", () => {
  assert.throws(() =>
    validateSuggestedDonationsBody({ amounts: [10], options: [{ amountUSD: 0, label: { ar: "x" } }] })
  );
  assert.throws(() =>
    validateSuggestedDonationsBody({ amounts: [10], options: [{ amountUSD: -5, label: { ar: "x" } }] })
  );
});

test("validateSuggestedDonationsBody: rejects a named amount with no label", () => {
  assert.throws(() =>
    validateSuggestedDonationsBody({ amounts: [10], options: [{ amountUSD: 15, label: "" }] })
  );
  assert.throws(() =>
    validateSuggestedDonationsBody({ amounts: [10], options: [{ amountUSD: 15, label: { ar: "   " } }] })
  );
});

test("validateSuggestedDonationsBody: caps named amounts and keeps only the first default", () => {
  const tooMany = Array.from({ length: MAX_IMPACT_OPTIONS + 1 }, (_, i) => ({
    amountUSD: i + 1,
    label: { ar: `خيار ${i}` },
  }));
  assert.throws(() => validateSuggestedDonationsBody({ amounts: [10], options: tooMany }));

  const twoDefaults = [
    { amountUSD: 10, label: { ar: "أ" }, default: true },
    { amountUSD: 20, label: { ar: "ب" }, default: true },
  ];
  const v = validateSuggestedDonationsBody({ amounts: [10], options: twoDefaults });
  assert.deepEqual(
    v?.options.map((o) => o.default),
    [true, false]
  );
});

test("validateSuggestedDonationsBody: body.suggestedDonations === null still clears the whole field (unaffected by options logic)", () => {
  // This mirrors the route's own `if (body.suggestedDonations === null)` branch, which bypasses
  // this function entirely — asserted here only as documentation of the contract this file owns.
  assert.equal(validateSuggestedDonationsBody(undefined), null);
});

// --- Named amounts are stored in USD; showing them in another currency must never guess. ---
// A wrong rate here is a wrong donation: 15 USD rendered as "15 TRY" takes ~3% of what the
// donor believes they gave. Every untrustworthy input must yield null so the dialog falls back
// to the plain, per-currency amounts the association configures from the dashboard.

const RATES = JSON.stringify({ rates: { TRY: 34.2, EUR: 0.92, KWD: 0.31 } });

test("convertImpactAmount: converts with a cached rate (rate = currency units per 1 USD)", () => {
  assert.equal(convertImpactAmount(15, "TRY", RATES), 15 * 34.2);
  assert.equal(convertImpactAmount(100, "EUR", RATES), 100 * 0.92);
  // Gulf currencies with a rate below 1 must convert down, not be mistaken for a missing rate.
  assert.equal(convertImpactAmount(100, "KWD", RATES), 100 * 0.31);
});

test("convertImpactAmount: USD (and the DEFAULT cookie) need no rate at all", () => {
  assert.equal(convertImpactAmount(15, "USD", null), 15);
  assert.equal(convertImpactAmount(15, "DEFAULT", null), 15);
  assert.equal(convertImpactAmount(15, "", null), 15);
  assert.equal(convertImpactAmount(15, null, null), 15);
});

test("convertImpactAmount: returns null instead of a 1:1 guess for every untrustworthy rate", () => {
  for (const [what, cached, currency] of [
    ["no cached rates at all", null, "TRY"],
    ["unparsable cache", "{not json", "TRY"],
    ["cache without a rates map", JSON.stringify({ time_last_update_utc: "x" }), "TRY"],
    ["currency missing from the map", RATES, "SAR"],
    ["rate is zero", JSON.stringify({ rates: { TRY: 0 } }), "TRY"],
    ["rate is negative", JSON.stringify({ rates: { TRY: -34 } }), "TRY"],
    ["rate is not a number", JSON.stringify({ rates: { TRY: "34.2" } }), "TRY"],
    ["rate is null", JSON.stringify({ rates: { TRY: null } }), "TRY"],
  ] as [string, string | null, string][]) {
    assert.equal(convertImpactAmount(15, currency, cached), null, what);
  }
});

test("convertImpactAmount: rejects a non-positive or non-finite amount", () => {
  for (const bad of [0, -5, NaN, Infinity]) {
    assert.equal(convertImpactAmount(bad, "TRY", RATES), null, String(bad));
  }
});
