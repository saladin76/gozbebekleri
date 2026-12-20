/**
 * Impact amounts ("السعر = الأثر") — quick-pick amounts that say what they buy.
 *
 * Instead of bare 50 / 100 / 250, a campaign can name its amounts:
 *   15$ ملابس وحذاء · 100$ سهم في خيمة · 1000$ خيمة كاملة
 *
 * Stored inside the existing `Campaign.suggestedDonations` JSON under a new,
 * optional `options` key, so no schema change is needed and campaigns without
 * it keep their current behaviour:
 *
 *   {
 *     "amounts": [15, 100, 1000],
 *     "options": [
 *       { "amountUSD": 15,   "label": { "ar": "ملابس وحذاء", "tr": "Kıyafet ve ayakkabı" } },
 *       { "amountUSD": 100,  "label": { "ar": "سهم في خيمة" } },
 *       { "amountUSD": 1000, "label": { "ar": "خيمة كاملة" }, "default": true }
 *     ]
 *   }
 *
 * The dashboard editor must write `options` without dropping `amounts` /
 * `byCurrency` (see docs/design-integration/README.md, phase 2).
 */

export interface ImpactOption {
  amountUSD: number;
  /** Label in the requested locale (falls back to Arabic, then the first one present). */
  label: string;
  /** Pre-selected option. At most one is true after parsing. */
  isDefault: boolean;
}

const FALLBACK_LOCALE = "ar";
export const MAX_IMPACT_OPTIONS = 4;

function pickLabel(raw: unknown, locale: string): string {
  if (typeof raw === "string") return raw.trim();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "";
  const map = raw as Record<string, unknown>;
  const read = (k: string) => (typeof map[k] === "string" ? (map[k] as string).trim() : "");
  return read(locale) || read(FALLBACK_LOCALE) || Object.keys(map).map(read).find(Boolean) || "";
}

/**
 * Reads `suggestedDonations.options` for one locale. Returns `[]` when the
 * campaign has no named amounts, so callers keep the plain amount buttons.
 * Options without a positive amount or without any label are dropped; the list
 * is capped at {@link MAX_IMPACT_OPTIONS} and keeps admin order.
 */
export function parseImpactOptions(suggestedDonations: unknown, locale: string): ImpactOption[] {
  if (!suggestedDonations || typeof suggestedDonations !== "object" || Array.isArray(suggestedDonations)) return [];
  const raw = (suggestedDonations as Record<string, unknown>).options;
  if (!Array.isArray(raw)) return [];

  const out: ImpactOption[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    const amount = typeof o.amountUSD === "number" ? o.amountUSD : Number(o.amountUSD);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const label = pickLabel(o.label, locale);
    if (!label) continue;
    out.push({ amountUSD: amount, label, isDefault: o.default === true });
    if (out.length === MAX_IMPACT_OPTIONS) break;
  }

  // Exactly one default: the first flagged one, else the middle option (the
  // design pre-selects the share, not the cheapest or the dearest).
  const flagged = out.findIndex((o) => o.isDefault);
  const pick = flagged >= 0 ? flagged : out.length ? Math.floor((out.length - 1) / 2) : -1;
  return out.map((o, i) => ({ ...o, isDefault: i === pick }));
}

/** The line under a project card: the first option, e.g. "60$ — سلة غذائية تسند عائلة". */
export function primaryImpactOption(options: ImpactOption[]): ImpactOption | null {
  return options[0] ?? null;
}
