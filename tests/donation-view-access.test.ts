import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { NextRequest, NextResponse } from "next/server";

import { donationViewCookieName, grantDonationView, hasDonationViewCookie, publicDonationView } from "../lib/donations/view-access";

process.env.NEXTAUTH_SECRET = "test-secret";
const A = "a".repeat(24), B = "b".repeat(24);
const withCookie = (name: string, value: string) =>
  new NextRequest("http://localhost/api", { headers: { cookie: `${name}=${value}` } });
const issued = (id: string) => grantDonationView(NextResponse.json({}), id).cookies.get(donationViewCookieName(id))!;

test("the creating browser is recognised for its own donation and no other", () => {
  const cookie = issued(A);
  assert.ok(hasDonationViewCookie(withCookie(cookie.name, cookie.value), A));
  assert.ok(!hasDonationViewCookie(withCookie(donationViewCookieName(B), cookie.value), B));
  assert.ok(!hasDonationViewCookie(withCookie(cookie.name, "0".repeat(64)), A));
  assert.ok(!hasDonationViewCookie(new NextRequest("http://localhost/api"), A));
});

test("scripts cannot read the cookie, and it survives the return from the bank", () => {
  assert.equal(issued(A).httpOnly, true);
  assert.equal(issued(A).sameSite, "lax");
});

const row = {
  id: A, status: "PAID", paidAt: new Date(), createdAt: new Date(), amount: 1, amountUSD: 1, totalAmount: 1,
  teamSupport: 0, coverFees: false, fees: 0, currency: "USD", paymentMethod: "CARD", provider: "PAYFOR",
  providerProcReturnCode: null, providerTxnResult: null, providerErrorMessage: null, subscriptionId: null,
  donor: { id: B, name: "Person", email: "p@example.invalid", phone: "+1", birthdate: "1990-01-01", city: "X" },
  comment: "private", providerRaw: { secret: 1 }, accessToken: "x",
  items: [{ id: "i", campaignId: "c", amount: 1, amountUSD: 1, campaign: { title: "T" }, giftRecipientPhone: "+2" }], categoryItems: [],
};

test("a bare donation id shows nothing that identifies a person", () => {
  const json = JSON.stringify(publicDonationView(row, "public"));
  for (const secret of ["Person", "p@example", "+1", "+2", "1990", "private", "secret"]) assert.ok(!json.includes(secret), secret);
});

test("the creating browser gets the name only, because the record was matched by a typed email", () => {
  const view = publicDonationView(row, "browser");
  assert.deepEqual(view.donor, { id: B, name: "Person" });
  assert.equal(view.limited, false);
});

test("the fields the checkout poll and the failure page read are still there", () => {
  const view = publicDonationView(row, "public");
  for (const key of ["status", "paidAt", "totalAmount", "currency", "provider", "providerProcReturnCode", "providerErrorMessage", "items"]) assert.ok(key in view, key);
});

test("every route that creates a guest donation hands over the cookie", () => {
  for (const f of ["app/api/donations/route.ts", "app/api/cart/payment/route.ts"])
    assert.equal(readFileSync(f, "utf8").match(/grantDonationView\(NextResponse/g)?.length, 2, f);
});
