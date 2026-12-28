/**
 * How a donation that never confirmed gets written off.
 *
 * Kept free of prisma and Stripe so it can be unit-tested on its own: the reconciler that uses it
 * instantiates both at module load.
 */

/** Recorded on aged-out rows so an abandoned cart stays distinguishable from a declined card. */
export const ABANDONED_MARKER = "ABANDONED_NEVER_COMPLETED";

/**
 * The gateway the donor was actually sent to. A row that went to PayFor must never be reported as
 * abandoned "at Stripe": the reconciler asks Stripe about every row, but only because Stripe is
 * the one gateway it can ask — not because every donation went there.
 */
export function gatewayLabel(provider: string | null | undefined): string | null {
  if (provider === "PAYFOR") return "PayFor";
  if (provider === "STRIPE") return "Stripe";
  return null;
}

/**
 * Did a gateway already answer about this donation?
 *
 * The PayFor callbacks record the bank's own return code and message WITHOUT marking the row
 * FAILED, because the Stripe retry may still rescue it. Those rows then age out in the reconciler.
 * Stamping them "abandoned" overwrites the only record of why the card was refused — the decline
 * codes vanish behind a wall of identical abandonment text, and nobody can see why donors are
 * being turned away.
 */
export function gatewayAlreadyAnswered(donation: {
  providerProcReturnCode?: string | null;
  providerErrorMessage?: string | null;
}): boolean {
  return (
    (donation.providerProcReturnCode ?? "").trim() !== "" ||
    (donation.providerErrorMessage ?? "").trim() !== ""
  );
}

/** The write-off message for a donation no gateway ever answered about. */
export function abandonedMessage(provider: string | null | undefined): string {
  const label = gatewayLabel(provider);
  return label
    ? `${ABANDONED_MARKER} — لم يكمل المتبرع عملية الدفع لدى ${label}`
    : `${ABANDONED_MARKER} — لم يكمل المتبرع عملية الدفع`;
}
