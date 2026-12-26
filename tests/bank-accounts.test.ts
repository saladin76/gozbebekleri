import test from "node:test";
import assert from "node:assert/strict";

import { parseBankCurrencies, publishableCurrencies } from "../lib/content/bank-account-write";

// Ported with the bank-accounts dashboard section from Minber al-Aqsa.
// Everything here guards one thing: an IBAN is a live payment destination, so a
// malformed or empty one must never reach a donor as something to transfer to.

test("publishableCurrencies: a row needs a number a donor can transfer to", () => {
  const rows = [
    { code: "TRY", iban: "TR790020500000802385800005", accountNo: null },
    { code: "USD", iban: null, accountNo: "826-82467702" },
    { code: "EUR", iban: null, accountNo: null },
    { code: "GBP", iban: "   ", accountNo: "  " },
  ];
  assert.deepEqual(publishableCurrencies(rows).map((r) => r.code), ["TRY", "USD"]);
});

test("publishableCurrencies: an account with nothing publishable yields an empty list, never a blank card", () => {
  assert.deepEqual(publishableCurrencies([{ code: "EUR", iban: null, accountNo: null }]), []);
  assert.deepEqual(publishableCurrencies([]), []);
});

test("parseBankCurrencies: keeps only three-letter ISO codes", () => {
  const out = parseBankCurrencies([
    { code: "try", iban: "TR79 0020 5000 0080 2385 8000 05" },
    { code: "TL", iban: "TR790020500000802385800006" },   // a label, not a currency
    { code: "EURO", iban: "TR790020500000802385800007" }, // ditto
    { code: "US", iban: "TR790020500000802385800008" },
  ]);
  assert.deepEqual(out?.map((c) => c.code), ["TRY"]);
});

test("parseBankCurrencies: an IBAN is stored as typed, minus spaces, upper-cased — never corrected", () => {
  const out = parseBankCurrencies([{ code: "TRY", iban: "tr79 0020 5000 0080 2385 8000 05" }]);
  assert.equal(out?.[0].iban, "TR790020500000802385800005");
  // A wrong-but-well-shaped IBAN is kept as given: the dashboard cannot know whether
  // an account exists, and silently "fixing" one would be worse than storing it.
  const bad = parseBankCurrencies([{ code: "USD", iban: "TR00000000000000000000000" }]);
  assert.equal(bad?.[0].iban, "TR00000000000000000000000");
});

test("parseBankCurrencies: a bare code with no identifier is dropped", () => {
  assert.deepEqual(parseBankCurrencies([{ code: "USD" }]), []);
  assert.deepEqual(parseBankCurrencies([{ code: "USD", accountNo: "", extNo: "", iban: "" }]), []);
});

test("parseBankCurrencies: the same account never holds one currency twice", () => {
  const out = parseBankCurrencies([
    { code: "USD", iban: "TR430001000826824677025005" },
    { code: "USD", iban: "TR530020900001643884000005" },
  ]);
  assert.equal(out?.length, 1);
  assert.equal(out?.[0].iban, "TR430001000826824677025005");
});

test("parseBankCurrencies: undefined means 'not submitted', an empty array means 'clear them'", () => {
  assert.equal(parseBankCurrencies(undefined), undefined);
  assert.deepEqual(parseBankCurrencies([]), []);
});
