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
