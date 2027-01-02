/**
 * One set of timings for the whole public site, so a button, a dialog and a
 * progress bar feel like parts of the same thing.
 *
 * - Things arrive on `out`: quick off the mark, long soft landing. Nothing
 *   bounces; this is a relief charity's donation site, not a game.
 * - Things leave on `in`, faster than they came: nobody waits for an exit.
 * - The closer to the finger, the shorter: 120ms for a press, 700ms at most for
 *   a figure or bar filling up, and never longer.
 *
 * Tailwind reads these (`ease-site-out`, `duration-site-base`), and Motion takes
 * the same numbers as arrays.
 */
type Curve = [number, number, number, number];

export const siteEase: Record<"out" | "in" | "inOut", Curve> = {
  out: [0.22, 1, 0.36, 1],
  in: [0.55, 0, 0.85, 0.36],
  inOut: [0.65, 0, 0.35, 1],
};

/** Milliseconds. */
export const siteDuration = {
  press: 120,
  fast: 180,
  base: 260,
  slow: 420,
  fill: 700,
} as const;

export const cssEase = (name: keyof typeof siteEase) => `cubic-bezier(${siteEase[name].join(",")})`;
