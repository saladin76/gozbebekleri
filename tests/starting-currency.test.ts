import test from "node:test";
import assert from "node:assert/strict";

import {
  countryWouldDecide,
  currencyForCountry,
  currencyForLocale,
  startingCurrency,
  DEFAULT_CURRENCY_BY_COUNTRY,
  DEFAULT_CURRENCY_BY_LOCALE,
  FALLBACK_CURRENCY,
} from "../lib/currency/starting-currency";
import { SUPPORTED_CURRENCY_CODES } from "../lib/supported-currencies";

test("the Turkish site starts on the lira and the Arabic site on the dollar", () => {
  assert.equal(startingCurrency("tr"), "TRY");
  assert.equal(startingCurrency("ar"), "USD");
});

test("the language decides even against the country it is read from", () => {
  // An Arabic reader inside Turkey starts on the dollar: the association asked
  // for Arabic to mean the dollar, and the language is the visitor's own choice.
  assert.equal(startingCurrency("ar", "TR"), "USD");
  assert.equal(startingCurrency("tr", "US"), "TRY");
});

test("a language that names no currency lets the country answer", () => {
  assert.equal(startingCurrency("en", "TR"), "TRY");
  assert.equal(startingCurrency("fr", "TR"), "TRY");
  assert.equal(startingCurrency("en", "US"), FALLBACK_CURRENCY);
  assert.equal(startingCurrency("de", null), FALLBACK_CURRENCY);
});

test("the country is only looked up when it could change the answer", () => {
  assert.equal(countryWouldDecide("ar"), false);
  assert.equal(countryWouldDecide("tr"), false);
  for (const locale of ["en", "fr", "de", "es", "pt", "id"]) {
    assert.equal(countryWouldDecide(locale), true, locale);
  }
});

test("a locale tag with a region or odd casing is still recognised", () => {
  for (const tag of ["TR", "tr-TR", " tr ", "Tr-tr"]) {
    assert.equal(currencyForLocale(tag), "TRY", tag);
  }
});

test("a missing or malformed country code is not guessed at", () => {
  for (const code of [null, undefined, "", "T", "TUR", "12", "XX "]) {
    assert.equal(currencyForCountry(code as string | null), null, String(code));
  }
});

test("nothing known still gives a currency to show", () => {
  assert.equal(startingCurrency(null, null), FALLBACK_CURRENCY);
  assert.equal(startingCurrency("klingon", "ZZ"), FALLBACK_CURRENCY);
});

test("every listed currency is one the site can actually price in", () => {
  for (const currency of [
    ...Object.values(DEFAULT_CURRENCY_BY_LOCALE),
    ...Object.values(DEFAULT_CURRENCY_BY_COUNTRY),
  ]) {
    assert.ok((SUPPORTED_CURRENCY_CODES as readonly string[]).includes(currency), currency);
  }
});

// The rule above only reaches the visitor if one component writes the cookie.
// Two of them wrote it once: CurrencyFromUrlSync set USD whenever none was
// there, and CurrencySelector then saw a cookie with no `currency_auto` marker
// beside it — which means "the visitor chose this" — and left it alone. The
// Turkish site shipped showing dollars, with every unit test passing.
import { readFileSync } from "node:fs";

test("only the selector writes the starting currency", () => {
  const sync = readFileSync("components/CurrencyFromUrlSync.tsx", "utf8");
  // It may still write what a ?currency= link asks for; what it must not do is
  // invent a default, because it knows nothing of the language or the country.
  assert.equal(/Cookies\.set\(\s*"currency"\s*,\s*"[A-Z]{3}"/.test(sync), false);
});

test("whose choice the currency was is recorded in one place, not as a cookie", () => {
  const sync = readFileSync("components/CurrencyFromUrlSync.tsx", "utf8");
  const selector = readFileSync("components/CurrencySelector.tsx", "utf8");
  // It was a second cookie once. The currency cookie landed on production and
  // this one did not, so the site read "the visitor chose this" from its
  // absence and the Turkish site stayed on whatever currency it first saw.
  assert.equal(/currency_auto/.test(sync + selector), false);
  assert.match(sync, /CURRENCY_CHOSEN_BY_SITE_KEY = "currency:setBySite"/);
  // Reading and writing it must never throw: Safari in private mode denies
  // localStorage, and a currency menu is not worth taking the page down for.
  assert.match(sync, /catch\s*\{/);
  // A link that names a currency is a choice, so it must clear the mark too,
  // or the language would go on overriding what the donor was sent.
  assert.match(sync, /markCurrencySetBySite\(false\)/);
  assert.match(selector, /markCurrencySetBySite\(true\)/);
  assert.match(selector, /markCurrencySetBySite\(false\)/);
});
