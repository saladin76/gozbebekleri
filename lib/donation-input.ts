import { SUPPORTED_CURRENCY_CODES } from "@/lib/supported-currencies";

/**
 * Validation for donation amounts arriving from the browser.
 *
 * Both `/api/donations` and `/api/stripe/intent` used to sum `item.amount`
 * straight out of the request body. A negative, NaN, string or absurd value
 * flowed into `totalAmount`, into the Stripe minor-unit conversion, and into
 * DonationItem rows that move campaign progress — so a crafted request could
 * drive a campaign's total up or down without paying.
 */

/** Largest single donation we will accept, in the donor's own currency. */
export const MAX_DONATION_AMOUNT = 1_000_000;

export type AmountIssue = { error: string };

/** A finite number strictly greater than zero and within the cap. */
export function isValidAmount(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= MAX_DONATION_AMOUNT
  );
}

/** Team support is optional, so zero is allowed here but negatives are not. */
export function isValidTeamSupport(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_DONATION_AMOUNT
  );
}

/**
 * Check every `amount` in a list of campaign or category items.
 * Returns null when the list is sound, otherwise the error to send back.
 */
export function validateItemAmounts(
  items: unknown,
  label: string
): AmountIssue | null {
  if (!Array.isArray(items)) return null;
  for (const item of items) {
    const amount = (item as { amount?: unknown })?.amount;
    if (!isValidAmount(amount)) {
      return {
        error: `Invalid ${label} amount: each must be a number greater than 0 and at most ${MAX_DONATION_AMOUNT}`,
      };
    }
  }
  return null;
}

/** Reject any currency code we do not actually support at the gateway. */
export function validateCurrency(currency: unknown): AmountIssue | null {
  const code = String(currency ?? "").trim().toUpperCase();
  if (!code || !SUPPORTED_CURRENCY_CODES.includes(code)) {
    return { error: "Unsupported currency" };
  }
  return null;
}

/**
 * The whole money side of a donation request in one call: both item lists,
 * the team-support add-on, the currency, and the resulting total.
 */
export function validateDonationInput(input: {
  items?: unknown;
  categoryItems?: unknown;
  teamSupport?: unknown;
  currency?: unknown;
  total: number;
}): AmountIssue | null {
  return (
    validateCurrency(input.currency) ??
    validateItemAmounts(input.items, "campaign item") ??
    validateItemAmounts(input.categoryItems, "category item") ??
    (isValidTeamSupport(input.teamSupport ?? 0)
      ? null
      : { error: "Invalid team support amount" }) ??
    (Number.isFinite(input.total) &&
    input.total > 0 &&
    input.total <= MAX_DONATION_AMOUNT
      ? null
      : { error: "Invalid donation total" })
  );
}
