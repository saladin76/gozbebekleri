import { SUPPORTED_CURRENCY_CODES } from "@/lib/supported-currencies";

/** What a visitor is shown before they have chosen anything. */
export const FALLBACK_CURRENCY = "USD";

/**
 * The currency a visitor starts on, by the language they are reading in.
 *
 * Everyone used to start on the dollar. Someone reading the Turkish site is
 * almost always in Turkey, holding lira, looking at an association whose bank
 * accounts are in lira — a page of dollar amounts puts a conversion between
 * them and the donation. Someone reading the Arabic site is as often abroad,
 * and the dollar is the currency they think in.
 *
 * The language is a better signal than the address the request comes from: the
 * visitor chose it, it is visible in the URL, and it needs no lookup. An Arabic
 * reader inside Turkey therefore starts on the dollar, which is what the
 * association asked for.
 *
 * A locale that is not listed starts on the dollar, as before.
 */
export const DEFAULT_CURRENCY_BY_LOCALE: Record<string, string> = {
  ar: "USD",
  tr: "TRY",
};

/** The starting currency for a locale. Never null: there is always a currency to show. */
export function currencyForLocale(locale: string | null | undefined): string {
  const key = String(locale || "").trim().toLowerCase().split("-")[0];
  const currency = DEFAULT_CURRENCY_BY_LOCALE[key];
  // A currency the site cannot price in would leave the visitor worse off than
  // the dollar they would otherwise have seen.
  if (currency && (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(currency)) {
    return currency;
  }
  return FALLBACK_CURRENCY;
}
