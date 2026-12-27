import test from "node:test";
import assert from "node:assert/strict";

import {
  dayOfRamadan,
  lastTenNights,
  msUntilStart,
  nightStartsOn,
  QADR_NIGHT,
  ramadanFor,
  RAMADAN_YEARS,
} from "../lib/ramadan/calendar";

const y1448 = RAMADAN_YEARS[0];

test("Laylat al-Qadr lands where Diyanet puts it", () => {
  // Diyanet's 2027 calendar: Kadir Gecesi on 5 March 2027. The 27th *day* of a
  // month starting 8 February is 6 March — the night comes before its day, and
  // getting that backwards would put every night on this page a day late.
  assert.equal(nightStartsOn(y1448, QADR_NIGHT), "2027-03-05");
});

test("the month runs from the first fast to the last", () => {
  assert.equal(y1448.startsOn, "2027-02-08");
  assert.equal(y1448.days, 29);
  // Day 29 is the last fast: 8 March 2027, which is what Diyanet publishes.
  assert.equal(dayOfRamadan(y1448, new Date("2027-03-08T09:00:00Z")), 29);
  assert.equal(dayOfRamadan(y1448, new Date("2027-03-09T09:00:00Z")), null);
});

test("the first day is day one, not day zero", () => {
  assert.equal(dayOfRamadan(y1448, new Date("2027-02-08T00:00:00Z")), 1);
  assert.equal(dayOfRamadan(y1448, new Date("2027-02-09T23:00:00Z")), 2);
  assert.equal(dayOfRamadan(y1448, new Date("2027-02-07T23:00:00Z")), null);
});

test("the countdown reaches zero at the first fast and stays there", () => {
  const before = msUntilStart(y1448, new Date("2027-02-07T00:00:00Z"));
  assert.equal(before, 86_400_000);
  assert.equal(msUntilStart(y1448, new Date("2027-02-08T00:00:00Z")), 0);
  // Never negative: a counter that runs backwards during Ramadan would be
  // worse than no counter.
  assert.equal(msUntilStart(y1448, new Date("2027-02-20T00:00:00Z")), 0);
});

test("a 29-day month has nine numbered nights in its last ten, not a made-up thirtieth", () => {
  const nights = lastTenNights(y1448);
  assert.equal(nights.length, 9);
  assert.equal(nights[0].night, 21);
  assert.equal(nights[0].startsOn, "2027-02-27");
  assert.equal(nights.at(-1)?.night, 29);
  assert.equal(nights.at(-1)?.startsOn, "2027-03-07");
});

test("the odd nights are marked, since those are the ones sought", () => {
  const odd = lastTenNights(y1448).filter((n) => n.odd).map((n) => n.night);
  assert.deepEqual(odd, [21, 23, 25, 27, 29]);
});

test("the page stays on this Ramadan until its last day has passed", () => {
  // Mid-month it must not start counting down to next year.
  assert.equal(ramadanFor(new Date("2027-02-20T00:00:00Z"))?.hijri, 1448);
  assert.equal(ramadanFor(new Date("2027-03-08T23:00:00Z"))?.hijri, 1448);
  assert.equal(ramadanFor(new Date("2027-03-10T00:00:00Z"))?.hijri, 1449);
  assert.equal(ramadanFor(new Date("2026-12-27T00:00:00Z"))?.hijri, 1448);
});

test("past the table the page is told it does not know, rather than guessing", () => {
  assert.equal(ramadanFor(new Date("2031-01-01T00:00:00Z")), null);
});

test("only dates taken from a published calendar say they are published", () => {
  assert.equal(y1448.published, true);
  for (const year of RAMADAN_YEARS.slice(1)) assert.equal(year.published, false);
});
