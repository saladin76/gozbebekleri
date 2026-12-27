import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** `fs.globSync` is not in this project's @types/node, so the walk is spelled out. */
function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(full);
    return entry.name === "route.ts" ? [full] : [];
  });
}

import { csvCell, csvCellMinimal, neutraliseFormula } from "../lib/csv-safe";

// Excel and Sheets run a cell that opens with one of these, quotes and all:
// quoting is not protection, because Excel strips the quotes first.
test("a cell that would run as a formula is turned back into text", () => {
  for (const attack of [
    '=HYPERLINK("http://example.com","Click")',
    "+1+1",
    "-2+3",
    "@SUM(A1:A9)",
    "\t=1+1",
    "\r=1+1",
  ]) {
    assert.equal(neutraliseFormula(attack).startsWith("'"), true, attack);
  }
});

test("a real number stays a number, so totals still add up", () => {
  // The guard must not fire on "-12.5" — a column of apostrophe-prefixed text
  // does not sum, and the association reads these exports in Excel.
  for (const number of ["-12.5", "-3", "0", "1200", "7.25"]) {
    assert.equal(neutraliseFormula(number), number, number);
  }
  assert.equal(csvCell(-12.5), '"-12.5"');
  assert.equal(csvCell(0), '"0"');
});

test("ordinary text is left exactly as it is", () => {
  for (const text of ["حملة غزة", "Winter Appeal", "a-b", "x=y", "", "3 شهور"]) {
    assert.equal(neutraliseFormula(text), text, text);
  }
});

test("quotes inside a cell are doubled, not dropped", () => {
  assert.equal(csvCell('He said "yes"'), '"He said ""yes"""');
  assert.equal(csvCellMinimal('He said "yes"'), '"He said ""yes"""');
});

test("the minimal form quotes only when the cell needs it", () => {
  assert.equal(csvCellMinimal("plain"), "plain");
  assert.equal(csvCellMinimal("a,b"), '"a,b"');
  assert.equal(csvCellMinimal("line\nbreak"), '"line\nbreak"');
  assert.equal(csvCellMinimal(null), "");
});

test("an attack survives neither escaping step", () => {
  const attack = '=cmd|\' /C calc\'!A0';
  const out = csvCell(attack);
  assert.equal(out.startsWith(`"'=`), true, out);
});

// The point of the module is that no export builds its own escaper again.
test("no CSV export rolls its own cell escaper", () => {
  const routes = routeFiles("app/api");
  const offenders: string[] = [];
  for (const file of routes) {
    const source = readFileSync(file, "utf8");
    if (!/text\/csv/.test(source)) continue;
    // A local `cell` that quotes but does not neutralise is the bug this fixes.
    if (/function cell\s*\(/.test(source) && !/csv-safe/.test(source)) offenders.push(file);
  }
  assert.deepEqual(offenders, []);
});
