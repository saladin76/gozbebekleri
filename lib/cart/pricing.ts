type Priced = { amount: number; amountUSD?: number | null; currency?: string | null };

const code = (value: string | null | undefined) => (!value || value === "DEFAULT" ? "USD" : value.toUpperCase());

/**
 * The cart's items in the currency the checkout charges in.
 *
 * An item keeps the currency it was added in, and the checkout used to put its bare number next to
 * whatever currency the site showed: 1,000 lira added, then the site switched to dollars, was
 * charged as 1,000 dollars. Items already in that currency pass through untouched.
 *
 * Returns null when a rate is missing. Guessing an amount is never an option here.
 */
export function cartInCurrency<T extends Priced>(items: T[], target: string, rates: Record<string, number> | null | undefined): T[] | null {
  const to = code(target);
  const out: T[] = [];
  for (const item of items) {
    const from = code(item.currency ?? target);
    if (from === to) {
      out.push(item);
      continue;
    }
    const fromRate = from === "USD" ? 1 : rates?.[from];
    const toRate = to === "USD" ? 1 : rates?.[to];
    if (!fromRate || !toRate || !(fromRate > 0) || !(toRate > 0)) return null;
    out.push({ ...item, amount: Math.round((item.amount / fromRate) * toRate * 100) / 100, currency: to });
  }
  return out;
}

/**
 * The server's own check on the same mistake, for a stale tab or any other client. The item carries
 * the dollar value it had when it was added; if the amount now being charged is worth more than
 * double or less than half of that, the amount and the currency do not belong together. Ordinary
 * rate movement never comes close.
 */
export function amountContradictsItsUsd(amountUSD: unknown, convertedUSD: number): boolean {
  if (typeof amountUSD !== "number" || !(amountUSD > 0) || !(convertedUSD > 0)) return false;
  const ratio = convertedUSD / amountUSD;
  return ratio > 2 || ratio < 0.5;
}
