import test from "node:test";
import assert from "node:assert/strict";
import { saveSnapshots, snapshotKey } from "../lib/marketing/sync/save-snapshots";

const day = (d: number) => new Date(Date.UTC(2027, 0, d));
type R = { date: Date; adId: string; spend: number };

function store(initial: (R & { id: string })[] = []) {
  const db = [...initial];
  const calls = { find: 0, create: 0, update: 0, atOnce: 0, peak: 0 };
  const save = (rows: R[]) =>
    saveSnapshots<R, R & { id: string }>({
      rows,
      keyOf: (r) => snapshotKey(r.date, r.adId),
      keyOfExisting: (r) => snapshotKey(r.date, r.adId),
      toData: (r) => ({ ...r }),
      findExisting: async (dates) => (calls.find++, db.filter((x) => dates.some((d) => +d === +x.date))),
      createMany: async (data) => { calls.create++; (data as R[]).forEach((d) => db.push({ ...d, id: `n${db.length}` })); },
      update: async (id, data) => {
        calls.update++; calls.peak = Math.max(calls.peak, ++calls.atOnce);
        await new Promise((r) => setTimeout(r, 1));
        calls.atOnce--; Object.assign(db.find((x) => x.id === id)!, data);
      },
    });
  return { db, calls, save };
}

test("a thousand new rows take one read and one write", async () => {
  const s = store();
  const rows = Array.from({ length: 1000 }, (_, i) => ({ date: day(1 + (i % 7)), adId: `a${i}`, spend: i }));
  assert.equal(await s.save(rows), 1000);
  assert.deepEqual([s.calls.find, s.calls.create, s.calls.update], [1, 1, 0]);
});

test("running again updates the same rows and adds none", async () => {
  const s = store();
  const rows = Array.from({ length: 40 }, (_, i) => ({ date: day(1), adId: `a${i}`, spend: 1 }));
  await s.save(rows);
  await s.save(rows.map((r) => ({ ...r, spend: 2 })));
  assert.equal(s.db.length, 40);
  assert.ok(s.db.every((r) => r.spend === 2));
  assert.ok(s.calls.peak > 1 && s.calls.peak <= 15);
});

test("same ad on another day is another row; a repeated key keeps the later one", async () => {
  const s = store();
  await s.save([{ date: day(1), adId: "a", spend: 1 }, { date: day(2), adId: "a", spend: 5 }, { date: day(1), adId: "a", spend: 9 }]);
  assert.deepEqual(s.db.map((r) => r.spend).sort(), [5, 9]);
});

test("nothing to save touches nothing", async () => {
  const s = store();
  assert.equal(await s.save([]), 0);
  assert.equal(s.calls.find, 0);
});

test("a missing template id is one key however it is missing", () => {
  assert.equal(snapshotKey(day(1), "p", null), snapshotKey(day(1), "p", undefined));
});
