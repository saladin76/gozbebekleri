import test from "node:test";
import assert from "node:assert/strict";

import {
  currencyForLocale,
  localeFromPathname,
  startingCurrency,
  CURRENCY_SET_BY_SITE,
  CURRENCY_SET_BY_VISITOR,
  CURRENCY_SOURCE_COOKIE,
  DEFAULT_CURRENCY_BY_LOCALE,
  FALLBACK_CURRENCY,
} from "../lib/currency/starting-currency";
import { currencyForCountry } from "../lib/geo/country-to-currency";
import { SUPPORTED_CURRENCY_CODES } from "../lib/supported-currencies";
import { readFileSync } from "node:fs";

test("the Turkish site starts on the lira and the Arabic site on the dollar", () => {
  assert.equal(startingCurrency("tr"), "TRY");
  assert.equal(startingCurrency("ar"), "USD");
});

test("the language decides even against the country it is read from", () => {
  // This is the whole point: the association is in Turkey, so going by the
  // address alone put every Arabic reader on the lira. Most of them are abroad.
  assert.equal(startingCurrency("ar", "TR"), "USD");
  assert.equal(startingCurrency("tr", "US"), "TRY");
});

test("a language that names no currency keeps the country map it always had", () => {
  assert.equal(startingCurrency("en", "TR"), "TRY");
  assert.equal(startingCurrency("en", "SA"), currencyForCountry("SA"));
  assert.equal(startingCurrency("fr", "DE"), currencyForCountry("DE"));
  assert.equal(startingCurrency("de", "GB"), currencyForCountry("GB"));
});

test("a reader of one of those languages from nowhere known gets the dollar", () => {
  assert.equal(startingCurrency("en", null), FALLBACK_CURRENCY);
  assert.equal(startingCurrency("pt", "XX"), FALLBACK_CURRENCY);
});

test("the locale comes off the path the way the edge and the navbar both read it", () => {
  assert.equal(localeFromPathname("/tr/kampanyalar"), "tr");
  assert.equal(localeFromPathname("/ar"), "ar");
  assert.equal(localeFromPathname("/"), "");
  assert.equal(localeFromPathname(null), "");
});

test("a locale tag with a region or odd casing is still recognised", () => {
  for (const tag of ["TR", "tr-TR", " tr ", "Tr-tr"]) {
    assert.equal(currencyForLocale(tag), "TRY", tag);
  }
});

test("nothing known still gives a currency to show", () => {
  assert.equal(startingCurrency(null, null), FALLBACK_CURRENCY);
  assert.equal(startingCurrency("klingon", "ZZ"), FALLBACK_CURRENCY);
});

test("every listed currency is one the site can actually price in", () => {
  for (const currency of Object.values(DEFAULT_CURRENCY_BY_LOCALE)) {
    assert.ok((SUPPORTED_CURRENCY_CODES as readonly string[]).includes(currency), currency);
  }
});

// The edge is what actually writes the cookie on a first visit: it runs before
// SSR so pixels fire with the right currency. A rule that lives only in the
// client is a rule the visitor never sees — the Turkish site showed dollars
// through two merged attempts for exactly that reason.
test("the edge decides the first visit, with the language ahead of the country", () => {
  const proxy = readFileSync("proxy.ts", "utf8");
  assert.match(proxy, /startingCurrency\(localeFromPathname\(pathname\), country\)/);
  assert.equal(/currencyForCountry\(country\)/.test(proxy), false);
});

// The rule above only reaches the visitor if one component writes the cookie.
// Two of them wrote it once: CurrencyFromUrlSync set USD whenever none was
// there, and CurrencySelector then saw a cookie with no `currency_auto` marker
// beside it — which means "the visitor chose this" — and left it alone. The
// Turkish site shipped showing dollars, with every unit test passing.

test("only the edge invents a starting currency", () => {
  const sync = readFileSync("components/CurrencyFromUrlSync.tsx", "utf8");
  // It may still write what a ?currency= link asks for; what it must not do is
  // invent a default, because it knows nothing of the language or the country.
  assert.equal(/Cookies\.set\(\s*"currency"\s*,\s*"[A-Z]{3}"/.test(sync), false);
});

// Who chose the currency has to be written where the chooser can write it. The
// edge decides the first visit and can only write cookies, so the mark is a
// cookie; it was briefly localStorage, which the edge cannot reach, and the
// mark was then never set at all.
test("the mark is a cookie, and the edge sets it with the currency", () => {
  const proxy = readFileSync("proxy.ts", "utf8");
  assert.match(proxy, /response\.cookies\.set\(\s*CURRENCY_SOURCE_COOKIE/);
  assert.equal(CURRENCY_SOURCE_COOKIE, "currency_src");
  assert.match(proxy, /source === 'auto' \? CURRENCY_SET_BY_SITE : CURRENCY_SET_BY_VISITOR/);
  assert.equal(/localStorage/.test(proxy), false);
});

test("the three marks are distinct, and an unmarked cookie is the visitor's", () => {
  assert.notEqual(CURRENCY_SET_BY_SITE, CURRENCY_SET_BY_VISITOR);
  const selector = readFileSync("components/CurrencySelector.tsx", "utf8");
  // Reading "ours" as an exact match means no mark reads as the visitor's,
  // which is what every cookie from before this existed is.
  assert.match(
    selector,
    /Cookies\.get\(CURRENCY_SOURCE_COOKIE\) === CURRENCY_SET_BY_SITE/
  );
});

test("choosing a currency, by menu or by link, ends the language following it", () => {
  const selector = readFileSync("components/CurrencySelector.tsx", "utf8");
  const sync = readFileSync("components/CurrencyFromUrlSync.tsx", "utf8");
  for (const source of [selector, sync]) {
    assert.match(source, /CURRENCY_SOURCE_COOKIE, CURRENCY_SET_BY_VISITOR/);
  }
  assert.match(selector, /CURRENCY_SOURCE_COOKIE, CURRENCY_SET_BY_SITE/);
});

// The site writes its own currency into every internal link, and Next prefetches
// those links. Treating a link that names the currency the visitor already has
// as a choice marked every visitor as having chosen, seconds after arriving —
// which is how the language quietly stopped following them. The rule has to hold
// at the edge and in the client, because both see these links.
test("a link naming the currency already held is not a choice", () => {
  const proxy = readFileSync("proxy.ts", "utf8");
  const selector = readFileSync("components/CurrencySelector.tsx", "utf8");
  const sync = readFileSync("components/CurrencyFromUrlSync.tsx", "utf8");
  assert.match(proxy, /normalized !== existing\) source = 'user'/);
  for (const source of [selector, sync]) {
    assert.match(source, /const wasOn = Cookies\.get\("currency"\)/);
    assert.match(source, /if \(normalized !== wasOn\) \{/);
  }
});

test("the source is written only when there is something new to say", () => {
  const proxy = readFileSync("proxy.ts", "utf8");
  // Not folded into the currency write: a request that changes neither must
  // leave the mark exactly as it found it.
  assert.match(proxy, /let source: 'auto' \| 'user' \| null = null/);
  assert.match(proxy, /if \(source\) \{/);
});

// A prefetch is Next fetching a page nobody asked for. On a first visit it can
// outrun the cookie the page response is setting, so it sees no currency at
// all and the site's own ?currency= link looks like a decision — which marked
// every visitor as having chosen within seconds of arriving.
test("only a page the visitor actually opened can be them choosing a currency", () => {
  const proxy = readFileSync("proxy.ts", "utf8");
  assert.match(proxy, /if \(isVisitorNavigation\(req\) && normalized !== existing\) source = 'user'/);
  // Sec-Fetch-Dest is the browser's own word for it, and measuring against
  // production is how it was picked: `purpose: prefetch` arrives at the edge,
  // while an RSC header, a Next-Router-Prefetch header and the _rsc query
  // parameter all do not — Next strips _rsc from nextUrl before middleware
  // sees it. Everything but Sec-Fetch-Dest here is a fallback for clients that
  // send none of it.
  assert.match(proxy, /const dest = req\.headers\.get\('sec-fetch-dest'\)/);
  assert.match(proxy, /if \(dest\) return dest === 'document'/);
  // The fallbacks test for presence, not for a value: the values were what
  // the earlier attempts got wrong.
  assert.match(proxy, /req\.headers\.has\('rsc'\)/);
  assert.match(proxy, /req\.headers\.has\('next-router-prefetch'\)/);
  assert.match(proxy, /req\.url\.includes\('_rsc='\)/);
});
