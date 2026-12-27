import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  FEATURE_KEYS,
  REFUSAL_CODE,
  defaultSwitches,
  isFeatureKey,
  isRecurringCadence,
  normalizeSwitches,
  refusedBy,
  type FeatureKey,
} from "../lib/site-security/feature-switches-policy";
import { switchTexts } from "../lib/site-security/feature-switches-texts";
import { ATTACK_WINDOW_MS, attackDonorThreshold, cardAttackUntil } from "../lib/site-security/card-attack-policy";

/**
 * The rule that matters most here is the fail-open one: closing a donation channel has to be an
 * administrator's decision, never something a malformed document or a slow read arrives at on its
 * own. Every test below that passes junk into `normalizeSwitches` is testing that.
 */

const open = defaultSwitches();
const closed = (key: FeatureKey) => ({ ...defaultSwitches(), [key]: { ...defaultSwitches()[key], enabled: false } });

test("nothing is refused while every switch is untouched", () => {
  for (const method of ["CARD", "BANK_TRANSFER"]) {
    for (const recurring of [true, false]) {
      for (const signedIn of [true, false]) {
        assert.equal(refusedBy(open, { paymentMethod: method, recurring, signedIn }), null);
      }
    }
  }
});

test("only an explicit false closes a channel", () => {
  // A half-written document, a hand edit, a string "false", a zero — all have to read as open.
  for (const value of [undefined, null, 0, "false", "", {}, [], { enabled: "false" }, { enabled: 0 }]) {
    const switches = normalizeSwitches({ guestCardDonations: value });
    assert.equal(switches.guestCardDonations.enabled, true, JSON.stringify(value));
  }
  assert.equal(normalizeSwitches({ guestCardDonations: { enabled: false } }).guestCardDonations.enabled, false);
});

test("an unreadable document leaves every channel open", () => {
  for (const raw of [null, undefined, "x", 7, []]) {
    const switches = normalizeSwitches(raw);
    for (const key of FEATURE_KEYS) assert.equal(switches[key].enabled, true, `${key} / ${JSON.stringify(raw)}`);
  }
});

test("the guest card switch lets a signed-in donor through", () => {
  const switches = closed("guestCardDonations");
  assert.equal(refusedBy(switches, { paymentMethod: "CARD", recurring: false, signedIn: false }), "guestCardDonations");
  assert.equal(refusedBy(switches, { paymentMethod: "CARD", recurring: false, signedIn: true }), null);
  // And it never touches the other rail.
  assert.equal(refusedBy(switches, { paymentMethod: "BANK_TRANSFER", recurring: false, signedIn: false }), null);
});

test("closing new recurring plans does not touch one-time giving", () => {
  const switches = closed("recurringDonations");
  assert.equal(refusedBy(switches, { paymentMethod: "CARD", recurring: true, signedIn: true }), "recurringDonations");
  assert.equal(refusedBy(switches, { paymentMethod: "CARD", recurring: false, signedIn: true }), null);
});

test("every cadence that creates a plan counts as recurring", () => {
  // A cadence missed here is a switch that lies to the admin who flipped it.
  for (const cadence of ["DAILY", "FRIDAY", "MONTHLY", "monthly"]) {
    assert.equal(isRecurringCadence(cadence), true, cadence);
  }
  for (const cadence of ["ONE_TIME", "", null, undefined, "WEEKLY"]) {
    assert.equal(isRecurringCadence(cadence), false, String(cadence));
  }
});

test("the recurring switch wins when an order is both recurring and a guest card", () => {
  const switches = { ...closed("recurringDonations"), guestCardDonations: { ...open.guestCardDonations, enabled: false } };
  assert.equal(refusedBy(switches, { paymentMethod: "CARD", recurring: true, signedIn: false }), "recurringDonations");
});

test("each closed channel has its own code and a message that says what to do next", () => {
  for (const key of FEATURE_KEYS) {
    assert.ok(REFUSAL_CODE[key], key);
    for (const locale of ["ar", "tr", "en", "fr", "de", null]) {
      const text = switchTexts(locale)[key];
      assert.ok(text.length > 20, `${key}/${locale}`);
    }
  }
  // A donor told only "closed" leaves; one told "sign in and the card works" gives.
  assert.match(switchTexts("ar").guestCardDonations, /تسجيل الدخول|سجّلوا/);
  assert.match(switchTexts("en").guestCardDonations, /sign in/i);
});

test("an unknown key is not accepted as a switch", () => {
  for (const key of ["paypal", "albaraka", "", null, 7]) assert.equal(isFeatureKey(key), false, String(key));
  for (const key of FEATURE_KEYS) assert.equal(isFeatureKey(key), true, key);
});

test("the gate runs on BOTH creation paths", () => {
  // A switch enforced on one route and not the other is a switch that does not work: a bot posts
  // wherever it is not checked.
  for (const path of ["app/api/donations/route.ts", "app/api/cart/payment/route.ts"]) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    assert.match(source, /donationChannelRefusal/, path);
    assert.match(source, /channelRefusal\.code/, path);
  }
});

/* ── The card-testing alarm ───────────────────────────────────────────────── */

const failure = (donorId: string, minutesAgo: number, now: number) => ({
  donorId,
  createdAt: new Date(now - minutesAgo * 60_000),
});

test("one donor retrying a refused card five times never raises the alarm", () => {
  const now = Date.now();
  const rows = [0, 1, 2, 3, 4].map((minute) => failure("donor-a", minute, now));
  assert.equal(cardAttackUntil(rows, now, 6), null, "a person having a bad evening is not an attack");
});

test("many different donors failing in the same minutes does raise it", () => {
  const now = Date.now();
  const rows = ["a", "b", "c", "d", "e", "f"].map((id, index) => failure(`donor-${id}`, index * 0.5, now));
  const until = cardAttackUntil(rows, now, 6);
  assert.ok(until && until > now, "six distinct donors inside the window");
});

test("the same donors spread beyond the window do not", () => {
  const now = Date.now();
  const spacing = ATTACK_WINDOW_MS / 60_000 + 1;
  const rows = ["a", "b", "c", "d", "e", "f"].map((id, index) => failure(`donor-${id}`, index * spacing, now));
  assert.equal(cardAttackUntil(rows, now, 6), null);
});

test("a batch of scheduled renewals failing together is not an attack", () => {
  // The recurring scheduler fails many plans at once when a gateway is down. Those are not visitors.
  const now = Date.now();
  const rows = ["a", "b", "c", "d", "e", "f", "g"].map((id, index) => ({
    ...failure(`donor-${id}`, index * 0.2, now),
    billingReason: "subscription_cycle",
  }));
  assert.equal(cardAttackUntil(rows, now, 6), null);
});

test("the threshold is never allowed low enough to trip on ordinary declines", () => {
  assert.equal(attackDonorThreshold("2"), 6);
  assert.equal(attackDonorThreshold("0"), 6);
  assert.equal(attackDonorThreshold("abc"), 6);
  assert.equal(attackDonorThreshold(undefined), 6);
  assert.equal(attackDonorThreshold("10"), 10);
});

test("the alarm blocks nothing here, and says so", () => {
  // At minberiaksa it forces 3D on a 2D payment. Every card here is already 3D, so blocking would
  // cost real donors for no gain. If this ever changes, the comment and the dashboard copy must too.
  const source = readFileSync(new URL("../lib/site-security/card-attack.ts", import.meta.url), "utf8");
  assert.match(source, /raises a signal; it blocks nothing/i);
  assert.doesNotMatch(source, /donationChannelRefusal/, "the alarm must not reach into the switches");
});
