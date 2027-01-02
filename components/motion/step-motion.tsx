"use client";

import { useRef, type ReactNode } from "react";
import { MotionConfig, type Variants } from "motion/react";
import { siteDuration, siteEase } from "@/lib/design/motion-tokens";

const s = (ms: number) => ms / 1000;

export const enter = { duration: s(siteDuration.base), ease: siteEase.out };
export const leave = { duration: s(siteDuration.press), ease: siteEase.in };

/** Wraps anything animated by Motion: a visitor who asked for less motion gets fades, not movement. */
export function SiteMotion({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={enter}>
      {children}
    </MotionConfig>
  );
}

/**
 * Steps of a checkout. Going on brings the next step in from the side reading
 * moves towards, going back brings it from the other, so the donor can feel
 * where they are. `custom` is that side: +1 or -1 in screen pixels.
 */
export const stepVariants: Variants = {
  from: (side: number) => ({ opacity: 0, x: 18 * side }),
  here: { opacity: 1, x: 0, transition: enter },
  gone: (side: number) => ({ opacity: 0, x: -10 * side, transition: leave }),
};

/** +1 when the new step comes from the right of the screen, -1 from the left. */
export function useStepSide(step: number, rtl: boolean): number {
  const last = useRef({ step, forward: true });
  if (last.current.step !== step) last.current = { step, forward: step > last.current.step };
  return last.current.forward === rtl ? -1 : 1;
}
