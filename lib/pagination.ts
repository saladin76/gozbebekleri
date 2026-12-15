/**
 * Pagination parsing for API routes.
 *
 * `parseInt` is not safe on its own here. It returns NaN for a non-numeric
 * query value, and NaN survives Math.min/Math.max — `Math.max(1, NaN)` is NaN,
 * not 1 — so a clamp written the obvious way still passes NaN through to
 * Prisma's `take`/`skip`. It also accepts arbitrarily large values, which lets
 * a caller ask for the whole table in one query.
 *
 * These helpers always return a finite integer in range.
 */

function toInt(raw: string | null, fallback: number): number {
  if (raw == null || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.trunc(n);
}

/** 1-based page number, at least 1. */
export function parsePage(raw: string | null): number {
  return Math.max(1, toInt(raw, 1));
}

/** Page size, clamped to [1, max]. */
export function parseLimit(
  raw: string | null,
  { fallback = 10, max = 100 }: { fallback?: number; max?: number } = {},
): number {
  return Math.min(Math.max(1, toInt(raw, fallback)), max);
}
