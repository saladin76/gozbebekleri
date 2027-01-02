"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { canAnimateIn, whenSeen } from "@/lib/motion/in-view";

/**
 * Brings a block in softly the first time it is scrolled to. CSS only: the home
 * page keeps the Motion library out of its bundle on purpose.
 *
 * The server's HTML is fully visible. It is hidden only after the browser has
 * taken over, and only below the fold, so search engines, slow phones and anyone
 * without JavaScript always get the content.
 */
export function Reveal({
  children,
  className,
  index = 0,
}: {
  children: ReactNode;
  className?: string;
  /** Position in a row: each neighbour follows the last by a beat. */
  index?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !canAnimateIn(el)) return;
    el.dataset.reveal = "waiting";
    const stop = whenSeen(el, () => {
      el.dataset.reveal = "shown";
    });
    return () => {
      stop();
      delete el.dataset.reveal;
    };
  }, []);
  return (
    <div ref={ref} className={className} style={{ "--reveal-delay": `${Math.min(index, 5) * 60}ms` } as CSSProperties}>
      {children}
    </div>
  );
}
