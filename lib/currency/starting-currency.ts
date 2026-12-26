import { SUPPORTED_CURRENCY_CODES } from "@/lib/supported-currencies";

/** What a visitor is shown when neither their language nor their country says otherwise. */
export const FALLBACK_CURRENCY = "USD";

/**
 * The currency a visitor starts on, by the language they are reading in.
 *
 * Someone reading the Turkish site is almost always in Turkey, holding lira,
 * looking at an association whose bank accounts are in lira — a page of dollar
 * amounts puts a conversion between them and the donation. Someone reading the
 * Arabic site is as often abroad, and the dollar is the currency they think in,
 * so Arabic says the dollar out loud rather than leaving it to the address the
 * request comes from.
 *
 * A language listed here decides on its own: it is the visitor's own choice,
 * it is visible in the URL, and it needs no lookup.
 */
export const DEFAULT_CURRENCY_BY_LOCALE: Record<string, string> = {
  ar: "USD",
  tr: "TRY",
};

/**
 * And by the country they are in, for the languages that name no currency of
 * their own — English, French, German, Spanish, Portuguese, Indonesian. Someone
 * reading the English site from Turkey is a resident, not a visitor from
 * abroad, and the lira is what they hold.
 *
 * Only Turkey is listed, because that is what the association asked for.
 * Another country is one row — but each row changes what every visitor from
 * that country sees by default, so add one when it has been asked for, not on
 * the assumption that a country's own currency is always the wanted one.
 */
export const DEFAULT_CURRENCY_BY_COUNTRY: Record<string, string> = {
  TR: "TRY",
};

function priceable(currency: string | undefined): string | null {
  // A currency the site cannot price in would leave the visitor worse off than
  // the dollar they would otherwise have seen.
  if (!currency) return null;
  return (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(currency) ? currency : null;
}

/** The currency this language starts on, or null when the language does not say. */
export function currencyForLocale(locale: string | null | undefined): string | null {
  const key = String(locale || "").trim().toLowerCase().split("-")[0];
  return priceable(DEFAULT_CURRENCY_BY_LOCALE[key]);
}

/** The currency this country starts on, or null when the country does not say. */
export function currencyForCountry(countryCode: string | null | undefined): string | null {
  const code = String(countryCode || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  return priceable(DEFAULT_CURRENCY_BY_COUNTRY[code]);
}

/**
 * Both signals together, language first.
 *
 * Pass the country only once it is known; until then this answers from the
 * language alone, which for Arabic and Turkish — nearly all of the traffic —
 * is the whole answer and needs no lookup at all.
 */
export function startingCurrency(
  locale: string | null | undefined,
  countryCode?: string | null,
): string {
  return currencyForLocale(locale) ?? currencyForCountry(countryCode) ?? FALLBACK_CURRENCY;
}

/** Whether the country is worth looking up for this language, or the language already decided. */
export function countryWouldDecide(locale: string | null | undefined): boolean {
  return currencyForLocale(locale) === null;
}
