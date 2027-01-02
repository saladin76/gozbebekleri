/** What the server renders, repeated by a component until it has hydrated. */
export const beforeHydration = {
  currencyCode: "USD",
  currencySymbol: "$",
  exchangeRates: null,
  loading: true,
  getSelectedCurrency: () => "DEFAULT",
  convertToCurrency: (value: number) => ({ convertedValue: value, currency: "USD", exchangeRate: 1 }),
} as const;

export type Conversion = { convertedValue: number | null; currency: string | null };

/**
 * A dollar price in the donor's currency, or null while the rate is not known.
 * Null and never the dollar figure: that number under a lira label would be
 * charged as lira.
 */
export function localAmount(conversion: Conversion | null | undefined): number | null {
  const value = conversion?.convertedValue;
  return typeof value === "number" && Number.isFinite(value) && conversion?.currency ? value : null;
}
