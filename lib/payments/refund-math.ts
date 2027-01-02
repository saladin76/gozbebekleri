/**
 * What one refund event changes, given what was already refunded.
 *
 * `keep` is the share of the CURRENT counted value that stays, so two partial refunds in a row
 * compose correctly. Null when the event brings nothing new.
 */
export function refundStep(
  totalAmount: number,
  alreadyRefunded: number | null | undefined,
  cumulativeFraction: number,
): { full: boolean; keep: number; refundedAmount: number } | null {
  if (!(totalAmount > 0) || !Number.isFinite(cumulativeFraction)) return null;
  const before = Math.min(1, Math.max(0, (alreadyRefunded ?? 0) / totalAmount));
  const after = Math.min(1, cumulativeFraction);
  if (after <= before + 1e-6) return null;
  const full = after >= 1 - 1e-6;
  return { full, keep: full ? 0 : (1 - after) / (1 - before), refundedAmount: full ? totalAmount : totalAmount * after };
}
