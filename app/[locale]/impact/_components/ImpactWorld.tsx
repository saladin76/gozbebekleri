"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { pickText, type ImpactRegion } from "@/lib/impact/config";
import { girlName, MAP_PLACES } from "@/lib/impact/persona";
import { IMPACT_WORLD_SVG } from "./world-scene";
import { showcaseFontVars } from "@/lib/fonts/showcase";

type Props = {
  regions: ImpactRegion[];
  regionKey: string;
  onSelect: (region: ImpactRegion) => void;
  /** Campaign intro from the admin; falls back to the default line. */
  intro?: string;
};

/**
 * Illustrated map: each region's girl stands at her place; choosing one switches
 * the builder below to her. Scrolls sideways on phones.
 */
export default function ImpactWorld({ regions, regionKey, onSelect, intro }: Props) {
  const t = useTranslations("ImpactWorld");
  const locale = useLocale();
  const placed = regions.filter((r) => MAP_PLACES[r.key]);

  // Rendered twice (phones above the map, desktop over it); only one copy is the h1.
  const heading = (Tag: "h1" | "p") => (
    <>
      <span className="self-start rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-[#065EA4] shadow-[0_8px_18px_-12px_rgba(7,67,140,.5)]">
        {t("eyebrow")}
      </span>
      <Tag className="text-[34px] font-bold leading-[1.25] text-[#065EA4] lg:text-[46px] lg:leading-[1.2]">
        {t.rich("title", {
          em: (c) => (
            <span className="relative inline-block text-[#FC6A1C]">
              {c}
              <svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute -bottom-[.1em] -right-[2%] h-[.3em] w-[104%] overflow-visible">
                <path d="M4 13 C60 5,140 4,196 9" fill="none" stroke="#FC6A1C" strokeWidth="5" strokeLinecap="round" opacity=".85" />
              </svg>
            </span>
          ),
        })}
      </Tag>
      <p className="m-0 text-base leading-[1.7] text-[#5B6475] lg:text-lg">{intro || t("intro")}</p>
    </>
  );

  return (
    <section className={`${showcaseFontVars} mx-auto max-w-[1384px] px-4 font-[family-name:var(--font-brand)] sm:px-7`}>
      {/* Phones: heading above the map. */}
      <div className="mb-4 flex flex-col gap-2.5 lg:hidden">
        {heading("h1")}
        <p className="m-0 text-sm text-[#5B6475]">{t("swipe")}</p>
      </div>
      <div className="relative overflow-hidden rounded-[32px] shadow-[0_30px_60px_-40px_rgba(11,42,85,.5)] lg:rounded-[40px]">
        <div className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="relative aspect-[1440/760] min-w-[760px] lg:min-w-[980px]">
            <div dangerouslySetInnerHTML={{ __html: IMPACT_WORLD_SVG }} />
            <div className="absolute right-[4%] top-[7%] z-[6] hidden max-w-[458px] flex-col gap-3 lg:flex">{heading("p")}</div>
            {placed.map((r) => {
              const p = MAP_PLACES[r.key];
              const on = r.key === regionKey;
              const name = girlName(r.key, locale);
              const country = pickText(r.name, locale);
              return (
                <button
                  key={r.key}
                  type="button"
                  disabled={!r.active}
                  onClick={() => onSelect(r)}
                  aria-pressed={on}
                  aria-label={t("helpGirl", { name: name || country, country })}
                  className="group absolute flex -translate-x-1/2 -translate-y-full flex-col items-center disabled:cursor-not-allowed disabled:opacity-60"
                  style={{ left: `${p.x}%`, top: `${p.y}%`, zIndex: on ? 5 : 3 }}
                >
                  <span
                    className={`relative block w-auto transition-[height] duration-300 ease-out ${
                      on ? "h-[110px] lg:h-[190px] motion-safe:animate-[impactBob_5s_ease-in-out_infinite]" : "h-[96px] lg:h-[150px] group-hover:-translate-y-1"
                    } aspect-[380/475] drop-shadow-[0_10px_10px_rgba(31,40,66,.18)] transition-transform`}
                  >
                    <Image src={r.images.base} alt="" fill sizes="160px" className="object-contain object-bottom" />
                  </span>
                  <span
                    className={`-mt-1.5 flex items-baseline gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm shadow-[0_10px_22px_-12px_rgba(11,42,85,.5)] lg:text-[15px] ${
                      on ? "bg-[#065EA4] text-white" : "bg-white text-[#1F2842]"
                    }`}
                  >
                    <b>{country}</b>
                    {name && <span className="text-[13px] opacity-80">{name}</span>}
                    {!r.active && <span className="text-[12px] opacity-70">· {t("soon")}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
