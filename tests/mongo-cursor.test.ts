import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cursorBatch, drainCursor } from "../lib/mongo-cursor";

test("cursorBatch reads firstBatch or nextBatch and the cursor id", () => {
  assert.deepEqual(cursorBatch({ cursor: { id: 0, firstBatch: [{ _id: "a" }] } }), { id: 0, rows: [{ _id: "a" }] });
  assert.deepEqual(cursorBatch({ cursor: { id: "77", nextBatch: [{ _id: "b" }] } }), { id: "77", rows: [{ _id: "b" }] });
  assert.deepEqual(cursorBatch({}), { id: null, rows: [] });
  assert.deepEqual(cursorBatch(null), { id: null, rows: [] });
});

test("cursorBatch drops entries that are not documents rather than trusting them", () => {
  const { rows } = cursorBatch({ cursor: { id: 0, firstBatch: [{ _id: "a" }, "nope", null, ["x"], 7] } });
  assert.deepEqual(rows, [{ _id: "a" }]);
});

test("drainCursor pages through every getMore batch instead of stopping at the first", async () => {
  const calls: unknown[] = [];
  const runCommandRaw = async (command: unknown) => {
    calls.push(command);
    return { cursor: { id: 0, nextBatch: [{ _id: "c" }, { _id: "d" }] } };
  };
  const firstReply = { cursor: { id: "42", firstBatch: [{ _id: "a" }, { _id: "b" }] } };
  const rows = await drainCursor(runCommandRaw as never, firstReply, "Donation");
  assert.deepEqual(
    rows.map((r) => r._id),
    ["a", "b", "c", "d"],
    "both the first batch and every getMore batch are included, not just the first",
  );
  assert.equal(calls.length, 1, "stops once the cursor id comes back 0");
  assert.deepEqual(calls[0], { getMore: "42", collection: "Donation" });
});

test("drainCursor returns the first batch alone when the cursor is already exhausted", async () => {
  let called = false;
  const rows = await drainCursor(
    (async () => {
      called = true;
      return {};
    }) as never,
    { cursor: { id: 0, firstBatch: [{ _id: "a" }] } },
    "Donation",
  );
  assert.deepEqual(rows, [{ _id: "a" }]);
  assert.equal(called, false, "id 0 means exhausted: no getMore is sent");
});

test("drainCursor stops at maxDocs rather than looping forever on a never-ending cursor", async () => {
  let calls = 0;
  const runCommandRaw = async () => {
    calls += 1;
    return { cursor: { id: "9", nextBatch: [{ _id: String(calls) }] } };
  };
  const rows = await drainCursor(runCommandRaw as never, { cursor: { id: "9", firstBatch: [] } }, "Donation", 3);
  assert.equal(rows.length, 3);
  assert.ok(calls <= 4, "the sanity cap ends the loop");
});

/**
 * Regression guard. MongoDB caps a `find`/`aggregate` first batch at 101 documents whatever `limit`
 * the command carries, so a call site that asks for more than that and reads only `cursor.firstBatch`
 * is silently short by the rest — no error, nothing in the reply to notice. These five asked for
 * 200, 500, 5,000, a caller-supplied limit and an unbounded `batchSize`; each now drains its cursor.
 */
const DRAINED_CALL_SITES = [
  "lib/site-security/donation-guard.ts",
  "lib/service-renewals/store.ts",
  "lib/marketing/campaign-links/campaign-link-performance-service.ts",
  "lib/marketing/campaign-links/campaign-link-registry-service.ts",
  "lib/communication/delivery-retry-service.ts",
];

test("every call site that asks Mongo for more than one batch drains its cursor", () => {
  for (const path of DRAINED_CALL_SITES) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    assert.ok(
      source.includes("drainCursor"),
      `${path} reads more than one batch's worth of rows, so it must drain the cursor`,
    );
  }
});
