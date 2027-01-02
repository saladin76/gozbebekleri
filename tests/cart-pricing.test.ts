import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { amountContradictsItsUsd, cartInCurrency } from "../lib/cart/pricing";
import { useCart } from "../hooks/useCart";

const rates = { USD: 1, TRY: 50, EUR: 0.9 };
const read = (p: string) => fs.readFileSync(p, "utf8");

test("1,000 lira stays worth 1,000 lira after the site switches to dollars", () => {
  assert.equal(cartInCurrency([{ amount: 1000, currency: "TRY" }], "USD", rates)![0].amount, 20);
  assert.equal(cartInCurrency([{ amount: 100, currency: "USD" }], "TRY", rates)![0].amount, 5000);
  assert.equal(cartInCurrency([{ amount: 9, currency: "EUR" }], "TRY", rates)![0].amount, 500);
});

test("an item already in the charged currency is untouched, and needs no rates", () => {
  const item = { amount: 33.33, currency: "TRY" };
  assert.equal(cartInCurrency([item], "TRY", null)![0], item);
  assert.equal(cartInCurrency([{ amount: 5, currency: "DEFAULT" }], "USD", null)![0].amount, 5);
  assert.equal(cartInCurrency([{ amount: 5 }], "TRY", null)![0].amount, 5);
});

test("a missing rate never becomes a guessed amount", () => {
  assert.equal(cartInCurrency([{ amount: 1000, currency: "TRY" }], "USD", null), null);
  assert.equal(cartInCurrency([{ amount: 1000, currency: "TRY" }], "USD", { USD: 1 }), null);
  assert.equal(cartInCurrency([{ amount: 1000, currency: "TRY" }], "USD", { TRY: 0 }), null);
});

test("the server refuses an amount in the wrong currency and tolerates rate movement", () => {
  assert.equal(amountContradictsItsUsd(20, 1000), true);
  assert.equal(amountContradictsItsUsd(100, 2), true);
  assert.equal(amountContradictsItsUsd(20, 23), false);
  assert.equal(amountContradictsItsUsd(undefined, 1000), false);
  assert.match(read("app/api/cart/payment/route.ts"), /amountContradictsItsUsd\([\s\S]+?status: 409/);
});

test("exactly the paid items leave the cart, and only for the donation that paid them", () => {
  const cart = useCart.getState();
  cart.setItems([{ id: "a" }, { id: "b" }]);
  cart.startPayment({ donationId: "d1", itemIds: ["a"], onAccount: false });
  cart.addItem({ id: "c" });
  assert.deepEqual(useCart.getState().settlePayment("other"), []);
  assert.equal(useCart.getState().items.length, 3);
  useCart.getState().movePayment("d1", "d2");
  useCart.getState().settlePayment("d1");
  assert.equal(useCart.getState().items.length, 3, "the retry has the new id");
  useCart.getState().settlePayment("d2");
  assert.deepEqual(useCart.getState().items.map((i) => i.id), ["b", "c"]);
  useCart.getState().startPayment({ donationId: "d3", itemIds: ["s1"], onAccount: true });
  assert.deepEqual(useCart.getState().settlePayment("d3"), ["s1"]);
  assert.deepEqual(useCart.getState().settlePayment("d3"), [], "only once");
});

test("a donor may empty their own cart without a staff permission", () => {
  const route = read("app/api/cart/[id]/route.ts");
  assert.ok(route.indexOf("cartItem.userId === session.user.id") < route.indexOf("requireAdminOrDashboardPermission(session"));
});

test("the payment dialog closes on the result pages and reopens clean", () => {
  assert.match(read("components/Navbar.tsx"), /success\|donation-failed[\s\S]{0,120}setIsCartPaymentDialogOpen\(false\)/);
  assert.match(read("components/CartPaymentDialog.tsx"), /setRedirecting\(false\); setLoading\(false\); setCurrentStep\(0\)/);
});
