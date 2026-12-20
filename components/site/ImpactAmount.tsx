"use client";

import type { ImpactOption } from "@/lib/campaign/impact-options";

/**
 * "السعر = الأثر" — price and what it buys.
 *
 * - `ImpactLine`: one line under a project card ("60$ سلة غذائية تسند عائلة").
 * - `ImpactOptions`: the selectable amounts in a donation widget, each with its
 *   label (ملابس وحذاء 15$ · سهم في خيمة 100$ · خيمة كاملة 1000$).
 *
 * Amounts arrive in USD; pass `format` to show them in the donor's currency
 * (the CurrencyContext converter), so the labels stay true in every currency.
 */
export function ImpactLine({ option, format }: { option: ImpactOption; format: (usd: number) => string }) {
  return (
    <p className="m-0 flex items-baseline gap-2 px-4 pt-3.5">
      <span className="text-xl font-semibold text-site-blue">{format(option.amountUSD)}</span>
      <span className="text-sm text-site-body">{option.label}</span>
    </p>
  );
}

export function ImpactOptions({
  options,
  selectedUSD,
  onSelect,
  format,
  name = "impact-amount",
}: {
  options: ImpactOption[];
  selectedUSD: number | null;
  onSelect: (amountUSD: number) => void;
  format: (usd: number) => string;
  name?: string;
}) {
  return (
    <div role="radiogroup" className="flex gap-2">
      {options.map((o) => {
        const on = o.amountUSD === selectedUSD;
        return (
          <label
            key={`${o.amountUSD}-${o.label}`}
            className={`flex flex-1 cursor-pointer flex-col items-center gap-0.5 rounded-site-btn border-[1.5px] px-1.5 py-2.5 text-center transition-colors ${
              on ? "border-site-blue bg-site-tint" : "border-site-line-strong bg-white hover:border-site-blue/50"
            }`}
          >
            <input type="radio" name={name} className="sr-only" checked={on} onChange={() => onSelect(o.amountUSD)} />
            <span className={`text-[13px] ${on ? "text-site-blue" : "text-site-muted"}`}>{o.label}</span>
            <span className={`text-[17px] font-semibold ${on ? "text-site-blue" : "text-site-ink"}`}>{format(o.amountUSD)}</span>
          </label>
        );
      })}
    </div>
  );
}
