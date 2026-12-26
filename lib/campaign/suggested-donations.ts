/**
 * Campaign suggested quick-pick donation amounts (shown in DonationDialog).
 * Stored as JSON: { amounts: number[], byCurrency?: Record<string, number[]>, options?: RawImpactOption[] }.
 * If a currency has no override, `amounts` applies.
 *
 * `options` ("named amounts" / "السعر = الأثر") is read on the public site by
 * lib/campaign/impact-options.ts (parseImpactOptions). This file only owns
 * admin read/write of the raw array, and both read (parseSuggestedDonations)
 * and write (validateSuggestedDonationsBody) must carry it through unchanged
 * when the caller isn't touching it — see docs/design-integration/README.md §4:
 * "يجب أن يحفظ options دون مسح amounts/byCurrency" (and, symmetrically, saving
 * plain amounts/byCurrency must not silently drop an existing `options`).
 */

export const DEFAULT_SUGGESTED_DONATION_AMOUNTS = [10, 25, 50, 100, 250, 500];
export const MAX_IMPACT_OPTIONS = 4;

/** Admin-facing shape: label kept as a full per-locale map (or a bare string), unresolved. */
export type RawImpactOption = {
  amountUSD: number;
  label: string | Record<string, string>;
  default?: boolean;
};

export type SuggestedDonationsConfig = {
  amounts: number[];
  byCurrency: Record<string, number[]>;
  options: RawImpactOption[];
};

function normalizeCode(code: string): string {
  return String(code || "")
    .trim()
    .toUpperCase();
}

/** Parse comma/space-separated numbers from admin input. */
export function parseAmountsInput(input: string): number[] {
  if (!input || !String(input).trim()) return [];
  return String(input)
    .split(/[,،\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function normalizeAmountsArray(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const out: number[] = [];
  for (const x of raw) {
    const n = typeof x === "number" ? x : Number(x);
    if (Number.isFinite(n) && n > 0) out.push(n);
  }
  return out;
}

function normalizeByCurrency(raw: unknown): Record<string, number[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, number[]> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const code = normalizeCode(k);
    if (!code) continue;
    const arr = normalizeAmountsArray(v);
    if (arr.length) out[code] = arr;
  }
  return out;
}

function isPlainLabel(raw: unknown): raw is string | Record<string, string> {
  if (typeof raw === "string") return raw.trim().length > 0;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  return Object.values(raw as Record<string, unknown>).some((v) => typeof v === "string" && v.trim());
}

/** Lenient read of a stored `options` array: drops malformed entries instead of throwing. */
/**
 * Exported so other save paths for the same stored JSON (currently the dashboard's generic
 * content-editor validator, lib/content-editor/advanced-settings.ts) share one implementation
 * instead of re-deriving the same merge-on-omit / cap / single-default rules.
 */
export function normalizeOptionsArrayLenient(raw: unknown): RawImpactOption[] {
  if (!Array.isArray(raw)) return [];
  const out: RawImpactOption[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    const amountUSD = typeof o.amountUSD === "number" ? o.amountUSD : Number(o.amountUSD);
    if (!Number.isFinite(amountUSD) || amountUSD <= 0) continue;
    if (!isPlainLabel(o.label)) continue;
    out.push({ amountUSD, label: o.label as string | Record<string, string>, default: o.default === true });
    if (out.length === MAX_IMPACT_OPTIONS) break;
  }
  return out;
}

/** Coerce DB / API JSON into a normalized config (never empty amounts — use default). */
export function parseSuggestedDonations(raw: unknown): SuggestedDonationsConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      amounts: [...DEFAULT_SUGGESTED_DONATION_AMOUNTS],
      byCurrency: {},
      options: [],
    };
  }
  const o = raw as Record<string, unknown>;
  const amounts = normalizeAmountsArray(o.amounts);
  const byCurrency = normalizeByCurrency(o.byCurrency);
  return {
    amounts: amounts.length ? amounts : [...DEFAULT_SUGGESTED_DONATION_AMOUNTS],
    byCurrency,
    options: normalizeOptionsArrayLenient(o.options),
  };
}

/** Amounts to use for the given currency code (cookie / selector). */
export function resolveSuggestedAmountsForCurrency(
  config: SuggestedDonationsConfig,
  currencyCode: string
): number[] {
  const c = normalizeCode(currencyCode);
  if (c && c !== "DEFAULT" && config.byCurrency[c]?.length) {
    return config.byCurrency[c];
  }
  return config.amounts.length ? config.amounts : [...DEFAULT_SUGGESTED_DONATION_AMOUNTS];
}

const MAX_AMOUNTS = 12;
const MAX_CURRENCY_OVERRIDES = 20;

/** Strict validation of an admin-submitted `options` array; throws on malformed input. */
export function validateOptionsArray(raw: unknown): RawImpactOption[] {
  if (!Array.isArray(raw)) {
    throw new Error("options must be an array");
  }
  if (raw.length > MAX_IMPACT_OPTIONS) {
    throw new Error(`At most ${MAX_IMPACT_OPTIONS} named amounts`);
  }
  const out: RawImpactOption[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("Invalid named amount");
    }
    const o = item as Record<string, unknown>;
    const amountUSD = typeof o.amountUSD === "number" ? o.amountUSD : Number(o.amountUSD);
    if (!Number.isFinite(amountUSD) || amountUSD <= 0) {
      throw new Error("Invalid named amount: amountUSD must be a positive number");
    }
    if (!isPlainLabel(o.label)) {
      throw new Error("Invalid named amount: label is required");
    }
    out.push({ amountUSD, label: o.label as string | Record<string, string>, default: o.default === true });
  }
  // At most one default — keep the first flagged, same rule parseImpactOptions applies on read.
  const flagged = out.findIndex((o) => o.default);
  return out.map((o, i) => ({ ...o, default: flagged >= 0 ? i === flagged : false }));
}

/**
 * Validate body from admin API; returns null to omit update, or object to persist.
 *
 * `existingOptionsRaw` is the campaign's current `suggestedDonations.options` (straight from
 * the DB, unvalidated). When the submitted body doesn't include `options` at all, it is carried
 * over as-is so that editing plain amounts/byCurrency elsewhere never silently deletes named
 * amounts configured through the options editor — and vice versa.
 */
export function validateSuggestedDonationsBody(
  body: unknown,
  existingOptionsRaw?: unknown
): SuggestedDonationsConfig | null {
  if (body === undefined) return null;
  if (body === null) {
    throw new Error("Invalid suggestedDonations");
  }
  if (typeof body !== "object" || Array.isArray(body)) {
    throw new Error("Invalid suggestedDonations");
  }
  const o = body as Record<string, unknown>;
  let amounts = normalizeAmountsArray(o.amounts);
  if (amounts.length > MAX_AMOUNTS) {
    throw new Error(`At most ${MAX_AMOUNTS} suggested amounts`);
  }
  const byCurrency = normalizeByCurrency(o.byCurrency);
  const keys = Object.keys(byCurrency);
  if (keys.length > MAX_CURRENCY_OVERRIDES) {
    throw new Error(`At most ${MAX_CURRENCY_OVERRIDES} currency overrides`);
  }
  for (const arr of Object.values(byCurrency)) {
    if (arr.length > MAX_AMOUNTS) {
      throw new Error(`At most ${MAX_AMOUNTS} amounts per currency`);
    }
  }
  if (!amounts.length) {
    amounts = [...DEFAULT_SUGGESTED_DONATION_AMOUNTS];
  }
  const options =
    o.options === undefined
      ? normalizeOptionsArrayLenient(existingOptionsRaw)
      : validateOptionsArray(o.options);
  return { amounts, byCurrency, options };
}
