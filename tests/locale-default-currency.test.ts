import test from "node:test";
import assert from "node:assert/strict";

import {
  currencyForLocale,
  DEFAULT_CURRENCY_BY_LOCALE,
  FALLBACK_CURRENCY,
} from "../lib/currency/locale-default";
import { SUPPORTED_CURRENCY_CODES } from "../lib/supported-currencies";

test("the Turkish site starts on the lira and the Arabic site on the dollar", () => {
  assert.equal(currencyForLocale("tr"), "TRY");
  assert.equal(currencyForLocale("ar"), "USD");
});

test("a locale tag with a region or odd casing is still recognised", () => {
  for (const tag of ["TR", "tr-TR", " tr ", "Tr-tr"]) {
    assert.equal(currencyForLocale(tag), "TRY", tag);
  }
});

test("every other language keeps the dollar", () => {
  for (const locale of ["en", "fr", "de", "es", "pt", "id"]) {
    assert.equal(currencyForLocale(locale), FALLBACK_CURRENCY, locale);
  }
});

test("a missing or unknown language is never left without a currency", () => {
  for (const locale of [null, undefined, "", "zz", "klingon"]) {
    assert.equal(currencyForLocale(locale as string | null), FALLBACK_CURRENCY, String(locale));
  }
});

test("every listed currency is one the site can actually price in", () => {
  for (const currency of Object.values(DEFAULT_CURRENCY_BY_LOCALE)) {
    assert.ok((SUPPORTED_CURRENCY_CODES as readonly string[]).includes(currency), currency);
  }
});
