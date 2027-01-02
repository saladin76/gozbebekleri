"use client";

import { useEffect, useState } from "react";
import type NumberFlowType from "@number-flow/react";
import type { Format } from "@number-flow/react";
import { cssEase, siteDuration } from "@/lib/design/motion-tokens";

type Flow = typeof NumberFlowType;
let loaded: Flow | null = null;

const timing = { duration: siteDuration.slow, easing: cssEase("out") };

/**
 * A figure whose digits roll to their new value (NumberFlow).
 *
 * Used where the donor is changing an amount and should see it answer: the
 * cart's total, the zakat and impact totals, the shares total. Never on the final
 * confirmation or on anything sent to the bank: those stay plain text.
 *
 * Plain text comes first and NumberFlow takes over once its small file has
 * arrived, so it costs the page's first paint nothing and the figure is right
 * even if that file never comes.
 */
export function AnimatedNumber({
  value,
  locale,
  format,
  suffix,
  className,
}: {
  value: number;
  locale: string;
  format?: Format;
  suffix?: string;
  className?: string;
}) {
  const [Flow, setFlow] = useState<Flow | null>(() => loaded);
  useEffect(() => {
    if (Flow) return;
    let live = true;
    import("@number-flow/react")
      .then((m) => {
        loaded = m.default;
        if (live) setFlow(() => m.default);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [Flow]);

  const text = new Intl.NumberFormat(locale, format as Intl.NumberFormatOptions).format(value) + (suffix ?? "");
  if (!Flow) return <span className={className}>{text}</span>;
  return (
    <span className={`relative ${className ?? ""}`}>
      {/* The figure as real text, for screen readers; the rolling digits are for the eye. */}
      <span className="sr-only">{text}</span>
      <Flow
        aria-hidden="true"
        value={value}
        locales={locale}
        format={format}
        suffix={suffix}
        transformTiming={timing}
        spinTiming={timing}
        opacityTiming={{ duration: siteDuration.fast, easing: "ease-out" }}
        willChange
      />
    </span>
  );
}
