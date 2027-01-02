"use client";

import { useEffect, useRef } from "react";
import { canAnimateIn, whenSeen } from "@/lib/motion/in-view";

/**
 * The coloured part of a progress bar. It fills from the reading side the first
 * time it is seen. The width is the real figure from the start; only a transform
 * moves, so the bar never shows or announces a number that is not true.
 */
export function ProgressFill({ percent, className = "" }: { percent: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !canAnimateIn(el)) return;
    el.dataset.fill = "waiting";
    const stop = whenSeen(el, () => {
      el.dataset.fill = "shown";
    });
    return () => {
      stop();
      delete el.dataset.fill;
    };
  }, []);
  const width = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
  return <div ref={ref} className={`progress-fill ${className}`} style={{ width: `${width}%` }} />;
}
