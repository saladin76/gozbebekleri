import { currencyForCountry } from "@/lib/geo/country-to-currency";

/** What a visitor is shown when neither their language nor their country says otherwise. */
export const FALLBACK_CURRENCY = "USD";

/**
 * The currency a visitor starts on, by the language they are reading in.
 *
 * Someone reading the Turkish site is almost always in Turkey, holding lira,
 * looking at an association whose bank accounts are in lira. Someone reading
 * the Arabic site is as often abroad, and the dollar is the currency they think
 * in — so Arabic says the dollar out loud rather than leaving it to the address
 * the request came from, which for this association is usually Turkey.
 *
 * A language listed here decides on its own: it is the visitor's own choice and
 * it is visible in the URL.
 */
export const DEFAULT_CURRENCY_BY_LOCALE: Record<string, string> = {
  ar: "USD",
  tr: "TRY",
};

/** The currency this language starts on, or null when the language does not say. */
export function currencyForLocale(locale: string | null | undefined): string | null {
  const key = String(locale || "").trim().toLowerCase().split("-")[0];
  return DEFAULT_CURRENCY_BY_LOCALE[key] ?? null;
}

/**
 * Both signals, language first, then the country map the edge has always used
 * — English, French, German and the rest name no currency of their own, and a
 * reader of those from Riyadh or Berlin keeps getting the riyal or the euro
 * exactly as before.
 */
export function startingCurrency(
  locale: string | null | undefined,
  countryCode?: string | null,
): string {
  return currencyForLocale(locale) ?? currencyForCountry(countryCode) ?? FALLBACK_CURRENCY;
}

/** The locale segment of a path, or "" — `/tr/kampanyalar` → `tr`. */
export function localeFromPathname(pathname: string | null | undefined): string {
  return String(pathname || "/").split("/")[1] || "";
}

/**
 * Marks a currency this site picked rather than the visitor.
 *
 * The edge decides the first visit, so the edge is what writes this, and a
 * cookie is the only thing it can write. While it says `auto` the currency
 * keeps following the language, so a visitor who starts on the Turkish site
 * and switches to Arabic moves from the lira to the dollar with it. The first
 * time they pick a currency themselves — from the menu or through a
 * `?currency=` link — it becomes `user` and nothing moves it again.
 *
 * Someone whose cookie predates this has no mark at all, and no mark is read
 * as `user`: a currency that has been theirs for a year is not ours to change.
 */
export const CURRENCY_SOURCE_COOKIE = "currency_src";
export const CURRENCY_SET_BY_SITE = "auto";
export const CURRENCY_SET_BY_VISITOR = "user";
