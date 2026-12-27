import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { conversionRetryDue } from "../lib/tracking/conversion-retry-policy";

/**
 * `dispatchDonationPaid` sends a donation's Meta and GA4 conversions ONCE, when the payment
 * settles. Before this sweep, a network failure at that moment — or a process killed mid-send —
 * left the donation unreported for good: re-sending existed only as a button in the dashboard.
 * The donation is not lost, but the campaign that produced it never learns it worked, so the
 * bidding optimises against incomplete data.
 *
 * These tests pin the gate that decides when the sweep may try a donation again. The sweep itself
 * sends nothing twice: `sendDonationServerConversions` skips every event already SENT in the
 * ledger and takes a lease on the rest.
 */

const MINUTE = 60_000;
const NOW = 1_800_000_000_000;

test("a donation with no ledger rows yet is due", () => {
  assert.equal(conversionRetryDue([], NOW), "due");
});

test("a donation tried within the last half hour waits", () => {
  assert.equal(conversionRetryDue([{ updatedAt: new Date(NOW - 5 * MINUTE), attempts: 1 }], NOW), "wait");
  assert.equal(conversionRetryDue([{ updatedAt: new Date(NOW - 29 * MINUTE), attempts: 3 }], NOW), "wait");
});

test("a donation last tried over half an hour ago is due again", () => {
  assert.equal(conversionRetryDue([{ updatedAt: new Date(NOW - 31 * MINUTE), attempts: 3 }], NOW), "due");
});

test("the attempt cap stops the sweep rather than retrying forever", () => {
  assert.equal(conversionRetryDue([{ updatedAt: new Date(NOW - 10 * 60 * MINUTE), attempts: 8 }], NOW), "gave-up");
  // The cap wins over the wait: a row at the cap is never merely "wait".
  assert.equal(conversionRetryDue([{ updatedAt: new Date(NOW - MINUTE), attempts: 9 }], NOW), "gave-up");
});

test("either of a donation's two events being too recent holds the whole donation back", () => {
  // Donate and Purchase are sent together; retrying one alone would be a partial send.
  const rows = [
    { updatedAt: new Date(NOW - 90 * MINUTE), attempts: 2 },
    { updatedAt: new Date(NOW - 2 * MINUTE), attempts: 1 },
  ];
  assert.equal(conversionRetryDue(rows, NOW), "wait");
});

test("the ledger's two ways of storing a timestamp are both read", () => {
  // Rows written through Prisma's raw command carry ISO text; older rows carry a date, and
  // MongoDB's extended JSON wraps it again. Misreading any of them would read as "never tried".
  const recent = NOW - 2 * MINUTE;
  for (const updatedAt of [new Date(recent), new Date(recent).toISOString(), { $date: new Date(recent).toISOString() }]) {
    assert.equal(conversionRetryDue([{ updatedAt, attempts: 1 }], NOW), "wait", JSON.stringify(updatedAt));
  }
});

test("an unreadable timestamp is treated as never tried, not as recently tried", () => {
  // Failing open here means one extra attempt; failing closed would silently never retry.
  assert.equal(conversionRetryDue([{ updatedAt: "not a date", attempts: 1 }], NOW), "due");
  assert.equal(conversionRetryDue([{ attempts: 1 }], NOW), "due");
});

test("the sweep runs on the dispatch cron and reports what it could not resolve", () => {
  const route = readFileSync(new URL("../app/api/cron/resume-dispatches/route.ts", import.meta.url), "utf8");
  assert.match(route, /resumeMissingConversions/);
  // `agedOut` is past Meta's 7-day cutoff: nothing here resolves it, so it has to be visible.
  assert.match(route, /agedOut/);
  // A failure in one sweep must not hide the others' work.
  assert.match(route, /conversion sweep failed/);
});
