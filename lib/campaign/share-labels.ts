/**
 * Per-campaign custom names for the "share" donation unit on SHARES-mode campaigns.
 *
 * Stored on Campaign.shareLabels as Json:
 *   { "<locale>": { "singular": string, "plural": string } }
 *
 * e.g. a sheep-distribution campaign in two locales:
 *   {
 *     "ar": { "singular": "خروف", "plural": "خراف" },
 *     "en": { "singular": "sheep", "plural": "sheep" }
 *   }
 *
 * UI consumers call {@link resolveShareUnit} to get the right string for a
 * given (locale, count, kind). When the campaign-level config is missing or
 * incomplete, callers fall back to the generic translation strings.
 */

import { SUPPORTED_LOCALES, type SupportedLocale } from "@/lib/locales";

export const SHARE_LABEL_LOCALES = SUPPORTED_LOCALES;
export type ShareLabelLocale = SupportedLocale;

export interface ShareLabelEntry {
  singular: string;
  plural: string;
}

export type ShareLabelsConfig = Partial<Record<string, ShareLabelEntry>>;

/**
 * Defensive parser — admin-edited JSON might be partially filled or malformed.
 * Returns `null` when nothing usable is present (empty strings count as
 * missing, so the caller falls back to translations).
 */
export function parseShareLabels(raw: unknown): ShareLabelsConfig | null {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: ShareLabelsConfig = {};
  for (const [locale, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!locale || !value || typeof value !== "object" || Array.isArray(value)) continue;
    const obj = value as Record<string, unknown>;
    const singular = typeof obj.singular === "string" ? obj.singular.trim() : "";
    const plural = typeof obj.plural === "string" ? obj.plural.trim() : "";
    if (!singular && !plural) continue;
    out[locale] = {
      // If only one form is given, reuse it for both (better than blank).
      singular: singular || plural,
      plural: plural || singular,
    };
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Pick the singular or plural unit name for a locale. Returns null if the
 * campaign hasn't defined one for this locale, so the caller can fall back.
 *
 * The admin gives us two forms, singular and plural, and the locale's own
 * counting rules decide which one a number takes. For most of our locales that
 * is simply "one → singular, otherwise plural". Arabic counts differently: the
 * noun goes back to the singular from eleven upward, so "100 ربطة خبز" is right
 * and "100 ربطات خبز" is not — which is what the screen used to say.
 *
 * We read the rule off the locale rather than naming Arabic, so a language that
 * counts the same way is handled without another branch here.
 */
export function resolveShareUnit(
  labels: ShareLabelsConfig | null | undefined,
  locale: string,
  count: number
): string | null {
  if (!labels) return null;
  const entry = labels[locale];
  if (!entry) return null;
  const want = pluralFormForCount(locale, count) === "singular" ? entry.singular : entry.plural;
  return want && want.trim() ? want : null;
}

/**
 * Which of the two forms a count takes in this locale. Exported for tests.
 *
 * `Intl.PluralRules` gives the count's category; which of our two forms that
 * category maps to depends on whether the language counts the way Arabic does.
 * A language with a dual AND a "many" category (Arabic) sends its large numbers
 * back to the singular; elsewhere "other" is the ordinary plural.
 */
export function pluralFormForCount(locale: string, count: number): "singular" | "plural" {
  let rules: Intl.PluralRules;
  try {
    rules = new Intl.PluralRules(locale);
  } catch {
    // An unknown locale tag must not take the unit name down with it.
    return count === 1 ? "singular" : "plural";
  }
  const categories = rules.resolvedOptions().pluralCategories;
  // Indonesian marks no plural at all, so every count is "other" and the rule
  // below would hand a single bundle the plural word.
  if (!categories.includes("one")) return count === 1 ? "singular" : "plural";
  const countsLikeArabic = categories.includes("two") && categories.includes("many");
  switch (rules.select(count)) {
    case "one":
      return "singular";
    case "few":
      return "plural";
    case "many":
      // Arabic 11–99: back to the singular.
      return countsLikeArabic ? "singular" : "plural";
    case "other":
      // Arabic 100, 1000, …: singular again. Everywhere else this is the plural.
      return countsLikeArabic ? "singular" : "plural";
    default:
      // "zero", and "two" where we have no dual form to offer.
      return "plural";
  }
}

/** Convenience: the locale's plural form (or null), used for "Shares" badges
 *  where we don't have a concrete count yet. */
export function resolveSharePlural(
  labels: ShareLabelsConfig | null | undefined,
  locale: string
): string | null {
  if (!labels) return null;
  const entry = labels[locale];
  if (!entry) return null;
  return entry.plural && entry.plural.trim() ? entry.plural : null;
}

/** Convenience: the locale's singular form (or null). */
export function resolveShareSingular(
  labels: ShareLabelsConfig | null | undefined,
  locale: string
): string | null {
  if (!labels) return null;
  const entry = labels[locale];
  if (!entry) return null;
  return entry.singular && entry.singular.trim() ? entry.singular : null;
}

/** Normalise admin-form input into a clean Prisma payload. Strips empty rows
 *  and trims whitespace. Returns `null` when nothing meaningful was entered
 *  (caller should write `null`/`undefined` to the DB so we don't store empty objects). */
export function buildShareLabelsPayload(
  rows: Record<string, { singular?: string; plural?: string } | null | undefined>
): ShareLabelsConfig | null {
  const out: ShareLabelsConfig = {};
  for (const locale of SHARE_LABEL_LOCALES) {
    const row = rows[locale];
    if (!row) continue;
    const singular = row.singular?.trim() ?? "";
    const plural = row.plural?.trim() ?? "";
    if (!singular && !plural) continue;
    out[locale] = {
      singular: singular || plural,
      plural: plural || singular,
    };
  }
  return Object.keys(out).length > 0 ? out : null;
}
