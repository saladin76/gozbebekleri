/**
 * Quick-pick amounts the donor can actually pay.
 *
 * When a campaign has no per-currency amounts, the dialog shows the USD numbers
 * (10, 25, 50 …) in the donor's currency — "10 TRY" — while Stripe will not
 * charge less than ~1 USD in that currency (53 TRY at today's rate). Those
 * buttons can only produce the "minimum donation" warning. This hides them.
 *
 * Display only: the minimum check and every charge path stay exactly as they
 * are. If every preset is below the minimum, the list is returned unchanged so
 * the dialog never shows an empty grid.
 */
export function presetsAtOrAboveMinimum(presets: readonly number[], minimum: number): number[] {
  if (!Number.isFinite(minimum) || minimum <= 1) return [...presets];
  const payable = presets.filter((a) => Number.isFinite(a) && a >= minimum);
  return payable.length ? payable : [...presets];
}
