import test from "node:test";
import assert from "node:assert/strict";

import { currencyForCountry, DEFAULT_CURRENCY_BY_COUNTRY } from "../lib/currency/country-default";
import { SUPPORTED_CURRENCY_CODES } from "../lib/supported-currencies";

test("a visitor from Turkey starts on the lira", () => {
  assert.equal(currencyForCountry("TR"), "TRY");
  assert.equal(currencyForCountry("tr"), "TRY");
  assert.equal(currencyForCountry(" TR "), "TRY");
});

test("a country with no row keeps the usual default", () => {
  for (const code of ["US", "SA", "DE", "PS", "MA"]) {
    assert.equal(currencyForCountry(code), null, code);
  }
});

test("a missing or malformed country code is not guessed at", () => {
  for (const code of [null, undefined, "", "T", "TUR", "12", "XX "]) {
    assert.equal(currencyForCountry(code as string | null), null, String(code));
  }
});

test("every listed currency is one the site can actually price in", () => {
  // A currency the site cannot convert would leave the visitor worse off than
  // the dollar they would otherwise have seen.
  for (const currency of Object.values(DEFAULT_CURRENCY_BY_COUNTRY)) {
    assert.ok(
      (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(currency),
      currency
    );
  }
});
