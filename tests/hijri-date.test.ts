import test from "node:test";
import assert from "node:assert/strict";
import { hijriDate } from "../lib/certificates/hijri";

/**
 * The Hijri date on the certificate's register.
 *
 * It is a second line under the Gregorian one, so the only ways it can do harm
 * are by printing the Gregorian year twice under two labels (which is what a
 * runtime without the Islamic calendar would do, silently) or by printing
 * digits that a right-to-left formatter has reordered.
 */

const DAY = new Date("2026-12-27T12:00:00Z");

test("it gives the Hijri date, not the Gregorian one again", () => {
  const value = hijriDate(DAY, "ar");
  assert.ok(value, "the runtime should have the Um al-Qura calendar");
  assert.ok(!value.includes("2026"), value);
  assert.match(value, /14\d\d/, value);
});

test("it is Latin digits, like the Gregorian line beside it", () => {
  // An Arabic formatter returns Arabic-Indic digits and wraps the parts in
  // direction marks, which reorder the digits inside an isolated PDF cell.
  const value = hijriDate(DAY, "ar");
  assert.match(value, /[0-9]/);
  assert.doesNotMatch(value, /[\u0660-\u0669\u06f0-\u06f9]/);
  assert.doesNotMatch(value, /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/);
});

test("it follows the reader's language", () => {
  assert.notEqual(hijriDate(DAY, "tr"), hijriDate(DAY, "ar"));
  for (const locale of ["ar", "tr", "en", "fr", "ur"]) assert.ok(hijriDate(DAY, locale), locale);
});

test("a locale the runtime cannot format yields nothing, never a broken line", () => {
  assert.equal(hijriDate(DAY, "!!not-a-locale"), "");
  assert.equal(hijriDate(new Date(Number.NaN), "ar"), "");
});
