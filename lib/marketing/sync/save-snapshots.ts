/** Updates sent at once. Enough to hide the distance to the database without crowding it. */
const PARALLEL_UPDATES = 15;

type Keyed = { date: Date };

export function snapshotKey(date: Date, ...parts: (string | null | undefined)[]): string {
  return JSON.stringify([date.getTime(), ...parts.map((p) => p ?? null)]);
}

/**
 * Stores one platform's rows: an update where that row and day are already
 * kept, a new row where they are not.
 *
 * It used to ask the database about every row and then write every row, one
 * after the other. Each question crosses an ocean, so a week of ads took longer
 * than the five minutes a scheduled job is given and the whole sync was killed.
 * Now it reads what exists once, creates the new rows in one go and sends the
 * updates a few at a time.
 *
 * Two rows with the same key in one batch leave the later one, as before.
 */
export async function saveSnapshots<Row extends Keyed, Existing extends Keyed & { id: string }>(job: {
  rows: Row[];
  keyOf: (row: Row) => string;
  keyOfExisting: (row: Existing) => string;
  toData: (row: Row) => object;
  findExisting: (dates: Date[]) => Promise<Existing[]>;
  createMany: (data: object[]) => Promise<unknown>;
  update: (id: string, data: object) => Promise<unknown>;
}): Promise<number> {
  if (job.rows.length === 0) return 0;

  const latest = new Map<string, Row>();
  for (const row of job.rows) latest.set(job.keyOf(row), row);

  const dates = [...new Set(job.rows.map((r) => r.date.getTime()))].map((t) => new Date(t));
  const ids = new Map<string, string>();
  for (const row of await job.findExisting(dates)) {
    const key = job.keyOfExisting(row);
    if (!ids.has(key)) ids.set(key, row.id);
  }

  const fresh: object[] = [];
  const known: [string, object][] = [];
  for (const [key, row] of latest) {
    const id = ids.get(key);
    if (id) known.push([id, job.toData(row)]);
    else fresh.push(job.toData(row));
  }

  if (fresh.length > 0) await job.createMany(fresh);
  for (let i = 0; i < known.length; i += PARALLEL_UPDATES) {
    await Promise.all(known.slice(i, i + PARALLEL_UPDATES).map(([id, data]) => job.update(id, data)));
  }
  return job.rows.length;
}
