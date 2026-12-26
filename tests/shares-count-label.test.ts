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
