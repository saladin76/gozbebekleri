import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MAIN_GATEWAYS,
  gatewayUsesOwnCardForm,
  parseMainGateway,
  resolveGateway,
  type DonationCadence,
} from "../lib/payment-gateway";
import {
  decideNewCardRoute,
  frozenPaymentRoute,
  routingPhoneCountry,
  type CountryGatewayRule,
} from "../lib/donations/payment-routing";

const CADENCES: DonationCadence[] = ["ONE_TIME", "DAILY", "FRIDAY", "MONTHLY"];
const CURRENCIES = ["TRY", "USD", "EUR", "SAR", "GBP"];

/**
 * The rule this site used before routing existed, in one line, lifted from `DonationDialog`:
 *
 *     const use3D = payforEnabled && donationType === "ONE_TIME" && !fallbackClientSecret;
 *
 * Every test below that claims "unchanged" is measured against this, not against a description
 * of it. If the dialog's rule ever changes, this constant has to change with it and the whole
 * suite re-reads.
 */
const todaysGateway = (payforEnabled: boolean, cadence: DonationCadence, fellBack: boolean) =>
  payforEnabled && cadence === "ONE_TIME" && !fellBack ? "PAYFOR" : "STRIPE";

test("the dialog's own rule is still the one this suite is measured against", () => {
  const dialog = readFileSync(new URL("../components/DonationDialog.tsx", import.meta.url), "utf8");
  const expression = /const localUse3D =\s*([\s\S]{0,200}?);/.exec(dialog);
  assert.ok(expression, "DonationDialog still derives the local rule");
  const body = expression[1].replace(/\s+/g, " ");
  assert.match(body, /payforEnabled/);
  assert.match(body, /donationType === "ONE_TIME"/);
  assert.match(body, /!fallbackClientSecret/);
});

test("checkout falls back to the local rule whenever the server has not answered", () => {
  // This is the whole safety design: a slow, failing or absent /api/payment-route leaves
  // checkout working exactly as it did before routing existed. If this line ever becomes
  // `use3D = routedGateway === "PAYFOR"`, an outage silently moves every donor to Stripe.
  const dialog = readFileSync(new URL("../components/DonationDialog.tsx", import.meta.url), "utf8");
  assert.match(
    dialog,
    /const use3D = routedGateway \? routedGateway === "PAYFOR" : localUse3D;/,
    "use3D must fall back to the local rule when routedGateway is null",
  );
  assert.match(dialog, /setRoutedGateway\(null\)/, "the route is re-asked, not cached, when inputs change");
  // The fetch must not be able to hang the dialog.
  assert.match(dialog, /AbortController/);
});

test("the public route never leaks why a donor was routed", () => {
  // A donor has no business seeing the association's pins and country rules.
  const route = readFileSync(new URL("../app/api/payment-route/route.ts", import.meta.url), "utf8");
  const body = route.slice(route.indexOf("NextResponse.json({ gateway"));
  assert.doesNotMatch(body, /reason|ruleCountry|ipCountry|phoneCountry/);
});

test("with the default main gateway, every input routes exactly as it does today", () => {
  for (const payforEnabled of [true, false]) {
    for (const cadence of CADENCES) {
      for (const fellBack of [true, false]) {
        const resolved = resolveGateway({
          mainGateway: parseMainGateway(undefined), // an unset setting
          payforEnabled,
          donationType: cadence,
          forceStripe: fellBack,
        });
        assert.equal(
          resolved,
          todaysGateway(payforEnabled, cadence, fellBack),
          `payforEnabled=${payforEnabled} cadence=${cadence} fellBack=${fellBack}`,
        );
      }
    }
  }
});

test("an unset main gateway means PayFor, not Stripe", () => {
  // The default has to mean "carry on as before". Defaulting to Stripe would move every
  // one-time donation off PayFor the moment this field shipped.
  for (const value of [undefined, null, "", "ALBARAKA", 7, {}]) {
    assert.equal(parseMainGateway(value), "PAYFOR", String(value));
  }
  assert.deepEqual([...MAIN_GATEWAYS], ["PAYFOR", "STRIPE"]);
});

test("currency does not move the baseline", () => {
  // minberiaksa routes TRY to PayFor and the rest to Albaraka. Carrying that condition across
  // would have moved every non-TRY donation here to Stripe without anyone asking.
  for (const currency of CURRENCIES) {
    const route = decideNewCardRoute({ mainGateway: "PAYFOR", payforEnabled: true, currency });
    assert.equal(route.gateway, "PAYFOR", currency);
    assert.equal(route.reason, "DEFAULT");
    assert.equal(route.changedGateway, false);
  }
});

test("with nothing configured, the decision never moves off the baseline", () => {
  for (const payforEnabled of [true, false]) {
    for (const cadence of CADENCES) {
      for (const currency of CURRENCIES) {
        const route = decideNewCardRoute({
          mainGateway: "PAYFOR",
          payforEnabled,
          currency,
          donationType: cadence,
          phone: "+905551112233",
          ipCountry: "DE",
        });
        assert.equal(route.gateway, todaysGateway(payforEnabled, cadence, false));
        assert.equal(route.changedGateway, false);
        assert.equal(route.reason, "DEFAULT");
      }
    }
  }
});

test("a pinned donor overrides the baseline", () => {
  const route = decideNewCardRoute({
    mainGateway: "PAYFOR",
    payforEnabled: true,
    currency: "TRY",
    donorOverride: "STRIPE",
  });
  assert.equal(route.gateway, "STRIPE");
  assert.equal(route.reason, "DONOR_OVERRIDE");
  assert.equal(route.changedGateway, true);
});

test("a pin is never honoured onto a rail that cannot take the payment", () => {
  // PayFor switched off is an outage switch. A pin must not reopen it.
  const route = decideNewCardRoute({
    mainGateway: "STRIPE",
    payforEnabled: false,
    currency: "TRY",
    donorOverride: "PAYFOR",
  });
  assert.equal(route.gateway, "STRIPE");
  assert.equal(route.reason, "DEFAULT");
});

test("a country rule matches the donor's phone or where they are", () => {
  const rules: CountryGatewayRule[] = [{ country: "DE", gateway: "STRIPE", matchBy: "ANY" }];
  const byPhone = decideNewCardRoute({
    mainGateway: "PAYFOR",
    payforEnabled: true,
    currency: "EUR",
    phone: "+4915112345678",
    countryRules: rules,
  });
  assert.equal(byPhone.gateway, "STRIPE");
  assert.equal(byPhone.reason, "COUNTRY_RULE");
  assert.equal(byPhone.ruleCountry, "DE");

  const byIp = decideNewCardRoute({
    mainGateway: "PAYFOR",
    payforEnabled: true,
    currency: "EUR",
    ipCountry: "DE",
    countryRules: rules,
  });
  assert.equal(byIp.gateway, "STRIPE");
});

test("matchBy narrows which signal counts", () => {
  const phoneOnly: CountryGatewayRule[] = [{ country: "DE", gateway: "STRIPE", matchBy: "PHONE" }];
  assert.equal(
    decideNewCardRoute({ mainGateway: "PAYFOR", payforEnabled: true, currency: "EUR", ipCountry: "DE", countryRules: phoneOnly }).reason,
    "DEFAULT",
    "an IP match must not satisfy a PHONE rule",
  );
  const ipOnly: CountryGatewayRule[] = [{ country: "DE", gateway: "STRIPE", matchBy: "IP" }];
  assert.equal(
    decideNewCardRoute({ mainGateway: "PAYFOR", payforEnabled: true, currency: "EUR", phone: "+4915112345678", countryRules: ipOnly }).reason,
    "DEFAULT",
    "a phone match must not satisfy an IP rule",
  );
});

test("the donor's own phone wins over where they happen to be", () => {
  // A Turkish donor travelling is still a Turkish donor, and a VPN is not a country.
  const rules: CountryGatewayRule[] = [
    { country: "DE", gateway: "STRIPE", matchBy: "ANY" },
    { country: "TR", gateway: "PAYFOR", matchBy: "ANY" },
  ];
  const route = decideNewCardRoute({
    mainGateway: "STRIPE",
    payforEnabled: true,
    currency: "TRY",
    phone: "+905551112233",
    ipCountry: "DE",
    countryRules: rules,
  });
  assert.equal(route.ruleCountry, "TR");
  assert.equal(route.gateway, "PAYFOR");
});

test("a pinned donor beats every country rule", () => {
  const route = decideNewCardRoute({
    mainGateway: "PAYFOR",
    payforEnabled: true,
    currency: "EUR",
    phone: "+4915112345678",
    countryRules: [{ country: "DE", gateway: "PAYFOR", matchBy: "ANY" }],
    donorOverride: "STRIPE",
  });
  assert.equal(route.reason, "DONOR_OVERRIDE");
  assert.equal(route.gateway, "STRIPE");
});

test("routing never applies to a recurring plan", () => {
  for (const cadence of CADENCES.filter((c) => c !== "ONE_TIME")) {
    const route = decideNewCardRoute({
      mainGateway: "PAYFOR",
      payforEnabled: true,
      currency: "TRY",
      donationType: cadence,
      donorOverride: "PAYFOR",
      countryRules: [{ country: "TR", gateway: "PAYFOR", matchBy: "ANY" }],
      phone: "+905551112233",
    });
    assert.equal(route.gateway, "STRIPE", cadence);
    assert.equal(route.reason, "DEFAULT");
  }
});

test("an attempt that already fell back to Stripe is never routed back", () => {
  // Switching rails mid-attempt would charge the donor on one they have already left.
  const route = decideNewCardRoute({
    mainGateway: "PAYFOR",
    payforEnabled: true,
    currency: "TRY",
    forceStripe: true,
    donorOverride: "PAYFOR",
  });
  assert.equal(route.gateway, "STRIPE");
  assert.equal(route.reason, "DEFAULT");
});

test("Arabic and Persian digits in a phone number are read, not discarded", () => {
  assert.equal(routingPhoneCountry("+٩٠٥٥٥١١١٢٢٣٣"), "TR");
  assert.equal(routingPhoneCountry("00905551112233"), "TR");
  assert.equal(routingPhoneCountry("+90 555 111 22 33"), "TR");
  assert.equal(routingPhoneCountry("+49 (151) 1234-5678"), "DE");
});

test("junk in the phone field is not guessed at", () => {
  for (const value of [null, undefined, "", "not a phone", "123", "+1".repeat(60), 905551112233]) {
    assert.equal(routingPhoneCountry(value), null, String(value));
  }
});

test("a frozen route is read back, and anything else is refused", () => {
  const route = decideNewCardRoute({ mainGateway: "PAYFOR", payforEnabled: true, currency: "TRY" });
  assert.deepEqual(frozenPaymentRoute({ paymentRouting: route }), route);
  for (const raw of [null, undefined, {}, [], "x", { paymentRouting: { version: 2, gateway: "PAYFOR" } }, { paymentRouting: { version: 1, gateway: "ALBARAKA" } }]) {
    assert.equal(frozenPaymentRoute(raw), null, JSON.stringify(raw));
  }
});

test("only PayFor renders card inputs on our own page", () => {
  assert.equal(gatewayUsesOwnCardForm("PAYFOR"), true);
  assert.equal(gatewayUsesOwnCardForm("STRIPE"), false);
});
