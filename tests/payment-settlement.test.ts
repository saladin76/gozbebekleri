import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Prisma } from "@prisma/client";

import { alreadySettled, donationIdForInvoice, settleWithRetry } from "../lib/payments/settlement";

const conflict = (code: string) => new Prisma.PrismaClientKnownRequestError("x", { code, clientVersion: "test" });

test("one invoice always maps to one valid donation id", () => {
  assert.match(donationIdForInvoice("in_1"), /^[a-f0-9]{24}$/);
  assert.equal(donationIdForInvoice("in_1"), donationIdForInvoice("in_1"));
  assert.notEqual(donationIdForInvoice("in_1"), donationIdForInvoice("in_2"));
});

test("a lost race runs again, and any other failure reaches Stripe so it redelivers", async () => {
  for (const code of ["P2034", "P2002"]) {
    let calls = 0;
    assert.equal(await settleWithRetry(async () => { if (++calls < 3) throw conflict(code); return "ok"; }), "ok");
    assert.equal(calls, 3);
  }
  let other = 0;
  await assert.rejects(settleWithRetry(async () => { other++; throw new Error("db down"); }));
  assert.equal(other, 1);
  let always = 0;
  await assert.rejects(settleWithRetry(async () => { always++; throw conflict("P2034"); }, 2));
  assert.equal(always, 2);
});

test("paidAt, not status, decides whether a donation is settled", () => {
  assert.equal(alreadySettled({ paidAt: new Date() }), true);
  assert.equal(alreadySettled({ paidAt: null }), false);
});

test("every route that starts a payment refuses a paid donation before talking to a gateway", () => {
  for (const [file, gateway] of [
    ["app/api/stripe/charge/route.ts", "paymentIntents.create("],
    ["app/api/stripe/checkout/route.ts", "checkout.sessions.create("],
    ["app/api/stripe/subscribe/route.ts", "customers.create("],
    ["app/api/payfor/3dpay/initiate/route.ts", "const hash = payForHash("],
  ] as const) {
    const source = readFileSync(file, "utf8");
    const guard = source.indexOf("if (alreadySettled(donation))");
    assert.ok(guard > 0 && guard < source.indexOf(gateway), file);
  }
});

test("marking a donation failed also matches rows created without paidAt", () => {
  const source = readFileSync("lib/payments/donation-outcome.ts", "utf8");
  assert.ok(source.includes('donationFieldEmpty("paidAt")'));
  assert.ok(!/where: \{[^}]*paidAt: null/.test(source));
});
