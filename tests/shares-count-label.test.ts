import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import IntlMessageFormat from "intl-messageformat";

// A quick-pick is a number of shares but was labelled with money alone, so
// "11,000 TRY" was two shares and nothing said so. Each button now carries the
// count too — which only reads correctly if the plural rules do, and Arabic has
// a dual and a separate form past ten that a flat plural gets wrong.

const msgs = (locale: string) =>
  JSON.parse(readFileSync(`i18n/messages/${locale}.json`, "utf8")).DonationDialog;

const say = (locale: string, key: string, count: number) =>
  String(new IntlMessageFormat(msgs(locale)[key], locale).format({ count }));

test("Arabic counts shares the way Arabic counts: one, two, few, many", () => {
  assert.equal(say("ar", "sharesCountLabel", 1), "سهم واحد");
  assert.equal(say("ar", "sharesCountLabel", 2), "سهمان");
  assert.equal(say("ar", "sharesCountLabel", 3), "3 أسهم");
  assert.equal(say("ar", "sharesCountLabel", 10), "10 أسهم");
  assert.equal(say("ar", "sharesCountLabel", 11), "11 سهمًا");
  assert.equal(say("ar", "sharesCountLabel", 100), "100 سهم");
});

test("every locale renders the label for any count", () => {
  for (const locale of ["ar", "en", "tr", "fr", "id", "pt", "es", "de"]) {
    for (const key of ["sharesCountLabel"]) {
      assert.ok(msgs(locale)[key], `${locale}.${key} missing`);
      for (const count of [1, 2, 3, 11, 100]) {
        const out = say(locale, key, count);
        assert.ok(out && !out.includes("{"), `${locale}.${key} @${count} → ${out}`);
      }
    }
  }
});

test("English and Turkish read naturally too", () => {
  assert.equal(say("en", "sharesCountLabel", 1), "1 share");
  assert.equal(say("en", "sharesCountLabel", 4), "4 shares");
  // Turkish takes no plural suffix after a numeral.
  assert.equal(say("tr", "sharesCountLabel", 5), "5 hisse");
});

// The share-of-a-whole line only exists where there is a whole: a campaign with a
// fixed goal. An open-ended one has nothing to be a fraction of, so it shows none
// of this — the association asked for exactly that limit.
const shareWhole = (opts: {
  goalType: string; targetAmount: number; amountRaised: number; sharePriceUSD: number; picked: number;
}) => {
  const openGoal = opts.goalType === "OPEN";
  const unit = opts.sharePriceUSD ?? 0;
  const total = !openGoal && opts.targetAmount > 0 && unit > 0 ? Math.max(0, Math.round(opts.targetAmount / unit)) : 0;
  const done = total > 0 ? Math.min(total, Math.max(0, Math.floor(opts.amountRaised / unit))) : 0;
  return { total, done, show: total >= 2, after: Math.min(total, done + opts.picked) };
};

test("an open-ended campaign shows no shares-of-a-whole at all", () => {
  const r = shareWhole({ goalType: "OPEN", targetAmount: 0, amountRaised: 5000, sharePriceUSD: 100, picked: 3 });
  assert.equal(r.total, 0);
  assert.equal(r.show, false);
});

test("a campaign with a goal counts its whole and its completed part", () => {
  const r = shareWhole({ goalType: "FIXED", targetAmount: 10000, amountRaised: 4200, sharePriceUSD: 100, picked: 3 });
  assert.equal(r.total, 100);
  assert.equal(r.done, 42);
  assert.equal(r.show, true);
  assert.equal(r.after, 45);
});

test("a goal that does not divide evenly is not shown as a fraction of a share", () => {
  // 99.7 shares would read as a mistake; the total rounds, the completed part floors
  // so the page never claims a share nobody paid for.
  const r = shareWhole({ goalType: "FIXED", targetAmount: 9970, amountRaised: 4290, sharePriceUSD: 100, picked: 1 });
  assert.equal(r.total, 100);
  assert.equal(r.done, 42);
  assert.equal(Number.isInteger(r.total) && Number.isInteger(r.done), true);
});

test("a donation cannot push the project past its own goal on screen", () => {
  const r = shareWhole({ goalType: "FIXED", targetAmount: 1000, amountRaised: 900, sharePriceUSD: 100, picked: 50 });
  assert.equal(r.total, 10);
  assert.equal(r.after, 10);
});

test("a goal smaller than two shares shows nothing — there is no whole worth drawing", () => {
  const r = shareWhole({ goalType: "FIXED", targetAmount: 100, amountRaised: 0, sharePriceUSD: 100, picked: 1 });
  assert.equal(r.total, 1);
  assert.equal(r.show, false);
});

// A campaign may name its own unit ("ربطة خبز"). Where it does, that word must be
// the only one on the screen: the completed line used to say "سهمًا" while the
// picker under it said "ربطة خبز".
const unitFor = (labels: Record<string, { singular: string; plural: string }> | null, locale: string, count: number) => {
  const e = labels?.[locale];
  if (!e) return null;
  const want = count === 1 ? e.singular : e.plural;
  return want && want.trim() ? want : null;
};
const pickLabel = (labels: Record<string, { singular: string; plural: string }> | null, locale: string, count: number) => {
  const custom = unitFor(labels, locale, count);
  if (!custom) return null;
  return count === 1 ? custom : `${count} ${custom}`;
};

const bread = { ar: { singular: "ربطة خبز", plural: "ربطات خبز" } };

test("one of a named unit is the word alone, with no numeral in front", () => {
  assert.equal(pickLabel(bread, "ar", 1), "ربطة خبز");
});

test("more than one carries a grouped numeral", () => {
  assert.equal(pickLabel(bread, "ar", 35), "35 ربطات خبز");
});

test("a campaign without its own unit falls back to the locale's own forms", () => {
  assert.equal(pickLabel(null, "ar", 3), null);
});

// The percentage beside "مساهمتك" claims the donor moved the project. On a
// 33,333-share campaign a single share does not, and saying so would credit
// them with a figure already reached.
const movesTheNumber = (total: number, done: number, picked: number) => {
  const now = (done / total) * 100;
  const after = (Math.min(total, done + picked) / total) * 100;
  return Math.round(after) > Math.round(now);
};

test("a single share of 33,333 does not claim to move the project", () => {
  assert.equal(movesTheNumber(33333, 7885, 1), false);
});

test("a share that does move the shown percentage still says so", () => {
  assert.equal(movesTheNumber(100, 42, 3), true);
});

// The two forms the association types in are singular and plural; which one a
// number takes is the locale's business, not ours.
import { pluralFormForCount } from "../lib/campaign/share-labels";

test("Arabic sends large numbers back to the singular", () => {
  // 100 ربطة خبز, not 100 ربطات خبز — the screen used to say the second.
  assert.equal(pluralFormForCount("ar", 1), "singular");
  assert.equal(pluralFormForCount("ar", 5), "plural");
  assert.equal(pluralFormForCount("ar", 35), "singular");
  assert.equal(pluralFormForCount("ar", 100), "singular");
  assert.equal(pluralFormForCount("ar", 33333), "singular");
});

test("English and Turkish keep the ordinary plural", () => {
  for (const loc of ["en", "tr", "fr", "de", "es", "pt", "id"]) {
    assert.equal(pluralFormForCount(loc, 1), "singular", loc);
    assert.equal(pluralFormForCount(loc, 100), "plural", loc);
  }
});

test("an unusable locale tag still returns a form", () => {
  assert.equal(pluralFormForCount("", 1), "singular");
  assert.equal(pluralFormForCount("", 7), "plural");
});
