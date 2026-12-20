/**
 * Share blocks ("مربعات الأسهم") for SHARES-mode campaigns.
 *
 * A tent costs $1,000 and is sold as ten $100 shares: the card shows ten blocks
 * and colours the ones already taken. Everything is derived from fields the
 * Campaign already has — no new data:
 *
 *   total  = targetAmount / sharePriceUSD   (rounded down, capped)
 *   booked = currentAmount / sharePriceUSD  (rounded down, never above total)
 *
 * Amounts are in USD, the unit Campaign.targetAmount / currentAmount and
 * sharePriceUSD are stored in.
 */

export interface ShareProgressInput {
  fundraisingMode?: string | null;
  goalType?: string | null;
  sharePriceUSD?: number | null;
  targetAmount?: number | null;
  currentAmount?: number | null;
}

export interface ShareProgress {
  /** Price of one share in USD. */
  sharePriceUSD: number;
  /** Number of shares that make up one full unit (blocks drawn). */
  total: number;
  /** Shares already paid for. */
  booked: number;
  /** Shares still open. */
  remaining: number;
}

/** More blocks than this stop reading as "blocks"; the UI falls back to a bar. */
export const MAX_SHARE_BLOCKS = 20;

const isPositive = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/**
 * Returns the block model for a SHARES campaign with a fixed goal, or `null`
 * when blocks do not apply (amount mode, open goal, missing price/target, or
 * more than {@link MAX_SHARE_BLOCKS} shares in the goal).
 */
export function computeShareProgress(input: ShareProgressInput): ShareProgress | null {
  if (input.fundraisingMode !== "SHARES") return null;
  if (input.goalType && input.goalType !== "FIXED") return null;
  const price = input.sharePriceUSD;
  const target = input.targetAmount;
  if (!isPositive(price) || !isPositive(target)) return null;

  // Tolerate float noise (999.9999 / 100) before flooring.
  const total = Math.floor(target / price + 1e-9);
  if (total < 2 || total > MAX_SHARE_BLOCKS) return null;

  const raised = isPositive(input.currentAmount) ? input.currentAmount : 0;
  const booked = Math.min(total, Math.floor(raised / price + 1e-9));
  return { sharePriceUSD: price, total, booked, remaining: total - booked };
}
