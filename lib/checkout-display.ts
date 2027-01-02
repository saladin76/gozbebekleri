export const CHECKOUT_AMOUNT_FORMAT = { maximumFractionDigits: 3 } as const;

/** Checkout presentation only; never round or mutate the submitted donation amount. */
export function formatCheckoutAmount(amount: number): string {
  return new Intl.NumberFormat("en-US", CHECKOUT_AMOUNT_FORMAT).format(amount);
}
