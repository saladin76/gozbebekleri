import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeHydration, localAmount } from "../lib/currency-hydration";

const read = (p: string) => readFileSync(p, "utf8");
const LOCALES = ["ar", "en", "tr", "fr", "es", "de", "pt", "id"];

test("before hydration a price is exactly what the server printed: dollars", () => {
  assert.deepEqual(beforeHydration.convertToCurrency(42), { convertedValue: 42, currency: "USD", exchangeRate: 1 });
  assert.equal(beforeHydration.currencyCode, "USD");
  assert.equal(beforeHydration.currencySymbol, "$");
});

test("an unknown rate gives no amount, never the dollar figure under another label", () => {
  assert.equal(localAmount({ convertedValue: null, currency: null }), null);
  assert.equal(localAmount({ convertedValue: null, currency: "TRY" }), null);
  assert.equal(localAmount({ convertedValue: NaN, currency: "TRY" }), null);
  assert.equal(localAmount(null), null);
  assert.equal(localAmount({ convertedValue: 275, currency: "TRY" }), 275);
});

test("server-rendered prices take their currency from the hydration-safe hook", () => {
  for (const file of ["app/[locale]/_components/CampaignCard.tsx", "components/LocalizedSharePrice.tsx"]) {
    assert.doesNotMatch(read(file), /getCurrency(Symbol)?\(/, file);
  }
  for (const file of ["app/[locale]/campaign/_components/DonationSidebar.tsx", "components/LiveDonationsTicker.tsx"]) {
    assert.doesNotMatch(read(file), /toLocaleString\(undefined/, file);
  }
});

test("the Ramadan page only uses what the currency hook provides, and multiplies numbers", () => {
  const src = read("app/[locale]/ramadan/_components/RamadanPage.tsx");
  assert.doesNotMatch(src, /getCurrency\b/);
  assert.match(src, /localAmount\(convertToCurrency\(fitrahUnitUSD\)\)/);
  assert.match(src, /money\(localAmount\(convertToCurrency\(m\.unitPriceUSD\)\)\)/);
});

test("a card is saved only on the donor's tick, in both checkouts and on the server", () => {
  const controls = read("components/SavedCardControls.tsx");
  assert.match(controls, /details\.saveCard !== true/);
  assert.match(controls, /checked=\{cardDetails\.saveCard === true\}/);
  for (const file of ["components/DonationDialog.tsx", "components/CartPaymentDialog.tsx"]) {
    const src = read(file);
    assert.doesNotMatch(src, /post\("\/api\/credit-cards"/, file);
    assert.match(src, /saveCardIfAgreed\(cardDetails/, file);
    assert.match(src, /<SaveCardConsent/, file);
    assert.doesNotMatch(src, /saveCard: true/, file);
  }
  const route = read("app/api/credit-cards/route.ts");
  assert.ok(route.indexOf("body.saveConsent !== true") < route.indexOf("prisma.creditCard.create"));
});

test("the card texts exist in all eight languages", () => {
  for (const l of LOCALES) {
    const d = JSON.parse(read(`i18n/messages/${l}.json`)).DonationDialog;
    for (const k of ["saveCardConsent", "removeSavedCard", "removeSavedCardConfirm", "removeSavedCardFailed"]) {
      assert.ok(d[k]?.length > 5, `${l}.${k}`);
    }
  }
});
