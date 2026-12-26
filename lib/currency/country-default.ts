import { SUPPORTED_CURRENCY_CODES } from "@/lib/supported-currencies";

/**
 * The currency a first-time visitor from a given country starts on.
 *
 * Everyone used to start on USD, Turkish visitors included — the association's
 * own country, where the lira is what people hold and what the bank accounts
 * are in. A donor who wanted to give ₺500 had to find the currency menu first,
 * and a page of dollar amounts is one more thing between them and the donation.
 *
 * This is a starting point, not a decision: the moment a visitor picks a
 * currency themselves their choice is stored and this is never consulted again.
 * A `?currency=` link also wins, so campaign links keep working as written.
 *
 * Only Turkey is listed, because that is what the association asked for.
 * Another country is one row — but each row changes what every visitor from
 * that country sees by default, so add one when it has been asked for, not on
 * the assumption that a country's own currency is always the wanted one.
 */
export const DEFAULT_CURRENCY_BY_COUNTRY: Record<string, string> = {
  TR: "TRY",
};

/** The starting currency for an ISO-3166-1 alpha-2 code, or null to keep the usual default. */
export function currencyForCountry(countryCode: string | null | undefined): string | null {
  const code = String(countryCode || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  const currency = DEFAULT_CURRENCY_BY_COUNTRY[code];
  if (!currency) return null;
  // A currency the site cannot price in would leave the visitor worse off than
  // the dollar they would otherwise have seen.
  return (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(currency) ? currency : null;
}
