import assert from "node:assert/strict";
import { test } from "node:test";
import { computeShareProgress, MAX_SHARE_BLOCKS } from "../lib/campaign/share-progress";
import { parseImpactOptions, primaryImpactOption, MAX_IMPACT_OPTIONS } from "../lib/campaign/impact-options";
import { siteColors } from "../lib/design/site-tokens";

test("a $1,000 tent sold as $100 shares draws ten blocks and colours the paid ones", () => {
  const p = computeShareProgress({ fundraisingMode: "SHARES", goalType: "FIXED", sharePriceUSD: 100, targetAmount: 1000, currentAmount: 640 });
  assert.deepEqual(p, { sharePriceUSD: 100, total: 10, booked: 6, remaining: 4 });
});

test("share blocks never overflow and tolerate float noise", () => {
  assert.equal(computeShareProgress({ fundraisingMode: "SHARES", sharePriceUSD: 100, targetAmount: 999.9999999, currentAmount: 5000 })?.booked, 10);
  assert.equal(computeShareProgress({ fundraisingMode: "SHARES", sharePriceUSD: 50, targetAmount: 500, currentAmount: -20 })?.booked, 0);
});

test("share blocks only apply to fixed-goal SHARES campaigns with a sensible count", () => {
  assert.equal(computeShareProgress({ fundraisingMode: "AMOUNT", sharePriceUSD: 100, targetAmount: 1000 }), null);
  assert.equal(computeShareProgress({ fundraisingMode: "SHARES", goalType: "OPEN", sharePriceUSD: 100, targetAmount: 1000 }), null);
  assert.equal(computeShareProgress({ fundraisingMode: "SHARES", sharePriceUSD: null, targetAmount: 1000 }), null);
  assert.equal(computeShareProgress({ fundraisingMode: "SHARES", sharePriceUSD: 100, targetAmount: 100 }), null);
  assert.equal(computeShareProgress({ fundraisingMode: "SHARES", sharePriceUSD: 1, targetAmount: MAX_SHARE_BLOCKS + 1 }), null);
});

test("impact amounts read labels per locale and fall back to Arabic", () => {
  const raw = {
    amounts: [15, 100, 1000],
    options: [
      { amountUSD: 15, label: { ar: "ملابس وحذاء", tr: "Kıyafet ve ayakkabı" } },
      { amountUSD: 100, label: { ar: "سهم في خيمة" } },
      { amountUSD: 1000, label: { ar: "خيمة كاملة" } },
    ],
  };
  const tr = parseImpactOptions(raw, "tr");
  assert.deepEqual(tr.map((o) => o.label), ["Kıyafet ve ayakkabı", "سهم في خيمة", "خيمة كاملة"]);
  // No explicit default: the middle option (the share) is pre-selected.
  assert.deepEqual(tr.map((o) => o.isDefault), [false, true, false]);
  assert.equal(primaryImpactOption(tr)?.amountUSD, 15);
});

test("impact amounts honour an explicit default and drop broken entries", () => {
  const opts = parseImpactOptions(
    {
      options: [
        { amountUSD: 0, label: { ar: "صفر" } },
        { amountUSD: "60", label: "سلة غذائية" },
        { amountUSD: 7, label: {} },
        { amountUSD: 500, label: { ar: "الصهريج كاملًا" }, default: true },
        { amountUSD: 50, label: { ar: "سهم" }, default: true },
      ],
    },
    "ar",
  );
  assert.deepEqual(opts.map((o) => o.amountUSD), [60, 500, 50]);
  assert.deepEqual(opts.map((o) => o.isDefault), [false, true, false]);
});

test("campaigns without named amounts keep today's behaviour", () => {
  assert.deepEqual(parseImpactOptions(null, "ar"), []);
  assert.deepEqual(parseImpactOptions({ amounts: [50, 100, 250] }, "ar"), []);
  const many = { options: Array.from({ length: 9 }, (_, i) => ({ amountUSD: i + 1, label: `x${i}` })) };
  assert.equal(parseImpactOptions(many, "ar").length, MAX_IMPACT_OPTIONS);
});

test("action orange keeps white button text readable (WCAG AA 4.5:1)", () => {
  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  assert.ok(ratio(siteColors.action, "#FFFFFF") >= 4.5);
  assert.ok(ratio(siteColors.blue, "#FFFFFF") >= 4.5);
  assert.ok(ratio(siteColors.muted, "#FFFFFF") >= 4.5);
});
