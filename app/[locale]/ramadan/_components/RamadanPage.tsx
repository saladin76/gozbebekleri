"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { useCurrency } from "@/context/CurrencyContext";
import { localAmount } from "@/lib/currency-hydration";
import { showcaseFontVars } from "@/lib/fonts/showcase";
import CampaignCard, { type CampaignCardData } from "@/app/[locale]/_components/CampaignCard";
import { resolveShareUnit, type ShareLabelsConfig } from "@/lib/campaign/share-labels";
import {
  dayOfRamadan,
  lastTenNights,
  msUntilStart,
  nightStartsOn,
  QADR_NIGHT,
  ramadanFor,
} from "@/lib/ramadan/calendar";

// Loaded only when the donor opens checkout, and it is the same dialog the cart
// and the zakat page use. Nothing on this page introduces a payment path of its own.
const CartPaymentDialog = dynamic(() => import("@/components/CartPaymentDialog"), { ssr: false });

export type RamadanPick = {
  id: string;
  slug?: string | null;
  title: string;
  image?: string | null;
  /** Per-unit price, for a shares campaign: one person's fitrah, one month's sponsorship. */
  unitPriceUSD?: number | null;
  shareLabels?: ShareLabelsConfig | null;
};

type Props = {
  cards: CampaignCardData[];
  fitrah: RamadanPick | null;
  sponsorship: RamadanPick | null;
  iftar: RamadanPick | null;
};

const CTA =
  "flex items-center justify-center gap-2.5 rounded-full bg-[#C04E0C] font-bold text-white shadow-[0_14px_30px_-14px_rgba(192,78,12,.7)] transition hover:brightness-105 disabled:opacity-50";

function StarPattern({ id, stroke = "#065EA4", className = "" }: { id: string; stroke?: string; className?: string }) {
  return (
    <svg aria-hidden className={`pointer-events-none absolute opacity-[.06] ${className}`}>
      <defs>
        <pattern id={id} width="56" height="56" patternUnits="userSpaceOnUse">
          <path d="M28 4 L34.6 21.4 L52 28 L34.6 34.6 L28 52 L21.4 34.6 L4 28 L21.4 21.4 Z" fill="none" stroke={stroke} strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/** A crescent, drawn rather than fetched: one shape, no image request. */
function Crescent({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className={className} fill="none">
      <path
        d="M31.5 4a20 20 0 1 0 12 36.5A16.5 16.5 0 0 1 31.5 4Z"
        fill="currentColor"
      />
    </svg>
  );
}

export default function RamadanPage({ cards, fitrah, sponsorship, iftar }: Props) {
  const t = useTranslations("RamadanPage");
  const locale = useLocale();
  const { convertToCurrency, currencyCode } = useCurrency();

  // The clock starts on the client. Rendering a countdown on the server would
  // bake the server's "now" into the HTML and serve a stale one from the cache.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const year = useMemo(() => ramadanFor(now ?? new Date()), [now]);
  const dayNow = year && now ? dayOfRamadan(year, now) : null;
  const left = year && now ? msUntilStart(year, now) : null;
  const parts = useMemo(() => {
    if (left == null) return null;
    const s = Math.floor(left / 1000);
    return {
      days: Math.floor(s / 86400),
      hours: Math.floor((s % 86400) / 3600),
      minutes: Math.floor((s % 3600) / 60),
      seconds: s % 60,
    };
  }, [left]);

  const nights = year ? lastTenNights(year) : [];
  const dateLabel = (iso: string) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

  // ---- Fitrah calculator -------------------------------------------------
  const [people, setPeople] = useState(1);
  const [checkoutItems, setCheckoutItems] = useState<
    { id: string; amount: number; amountUSD: number; shareCount?: number | null; campaign: { id: string; title: string; images: string[]; shareLabels?: ShareLabelsConfig | null } }[] | null
  >(null);

  const fitrahUnitUSD = fitrah?.unitPriceUSD ?? null;
  const fitrahUnitLocal = fitrahUnitUSD != null ? localAmount(convertToCurrency(fitrahUnitUSD)) : null;
  const fitrahTotalLocal = fitrahUnitLocal != null ? Math.round(fitrahUnitLocal * people * 100) / 100 : null;
  // Whole amounts stay whole; a price such as 7.50 must not be shown as 8 and
  // then charged as 7.50.
  const money = (n: number | null) =>
    n == null
      ? "…"
      : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Math.round(n * 100) / 100)} ${currencyCode}`;
  /**
   * "3 أفراد" as one phrase, so the locale's own counting rules shape it. A
   * campaign that names its own unit supplies the word instead, and only the
   * numeral is formatted here.
   */
  const peopleLabel = (count: number) => {
    const unit = resolveShareUnit(fitrah?.shareLabels ?? null, locale, count);
    return unit ? t("fitrahPeopleCountUnit", { count, unit }) : t("fitrahPeopleCount", { count });
  };

  const payFitrah = () => {
    if (!fitrah || fitrahUnitUSD == null || fitrahTotalLocal == null) return;
    setCheckoutItems([
      {
        id: `fitrah-${fitrah.id}`,
        amount: fitrahTotalLocal,
        amountUSD: fitrahUnitUSD * people,
        shareCount: people,
        campaign: {
          id: fitrah.id,
          title: fitrah.title,
          images: fitrah.image ? [fitrah.image] : [],
          shareLabels: fitrah.shareLabels ?? null,
        },
      },
    ]);
  };

  const monthly = [sponsorship, iftar].filter(Boolean) as RamadanPick[];

  return (
    <div className={`${showcaseFontVars} relative overflow-x-clip bg-[#F9F9F9] pb-24 font-brand text-[#1F2842]`}>
      {/* ---- Hero: the month, and how long until it ------------------------ */}
      <section className="relative overflow-hidden border-t border-[#D9DEE6] bg-[#07438C] text-white">
        <StarPattern id="rm-hero" stroke="#fff" className="inset-0 h-full w-full" />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 end-[-60px] h-[320px] w-[320px] rounded-full bg-white/[.06] blur-2xl"
        />
        <div className="relative mx-auto flex max-w-[1280px] flex-col items-center gap-7 px-4 py-20 text-center sm:px-7 lg:py-[104px]">
          <Crescent className="h-12 w-12 text-[#F5B544] sm:h-14 sm:w-14" />
          <h1 className="m-0 text-[40px] font-bold leading-[1.15] tracking-[-0.01em] sm:text-[56px] lg:text-[68px]">
            {t("heroTitle")}
          </h1>
          <p className="m-0 max-w-[640px] text-base leading-[1.9] text-white/80 sm:text-[19px]">{t("heroIntro")}</p>

          {/* Nothing until the clock has started, so the server and the browser
              never disagree about what second it is. */}
          {parts && year ? (
            dayNow ? (
              <p className="m-0 rounded-full bg-white/10 px-6 py-3 text-lg font-bold sm:text-xl">
                {t("dayOf", { day: dayNow, total: year.days })}
              </p>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <span className="text-sm text-white/70">{t("untilRamadan")}</span>
                {/* No forced direction: on the Arabic page the days belong on
                    the right, where the reader starts. The figures are digits
                    and read the same way round either way. */}
                <div className="grid grid-cols-4 gap-2 sm:gap-3">
                  {([
                    [parts.days, t("days")],
                    [parts.hours, t("hours")],
                    [parts.minutes, t("minutes")],
                    [parts.seconds, t("seconds")],
                  ] as const).map(([value, label]) => (
                    <div
                      key={label}
                      className="min-w-[72px] rounded-2xl border border-white/15 bg-white/10 px-3 py-3 sm:min-w-[92px] sm:px-5"
                    >
                      <b className="block text-[30px] font-bold leading-none sm:text-[40px]">
                        {String(value).padStart(2, "0")}
                      </b>
                      <span className="mt-1.5 block text-[11px] text-white/70 sm:text-xs">{label}</span>
                    </div>
                  ))}
                </div>
                {/* Said plainly where the dates are an expectation rather than a
                    published calendar, instead of presenting a guess as fact. */}
                <span className="text-xs text-white/60">
                  {year.published ? t("datesPublished") : t("datesExpected")}
                </span>
              </div>
            )
          ) : (
            <div className="h-[132px]" />
          )}

          {cards.length > 0 ? (
            <a href="#ramadan-projects" className={`${CTA} mt-1 h-12 px-7 text-[15px]`}>
              {t("heroCta")}
            </a>
          ) : null}
        </div>
      </section>

      {/* ---- Ramadan's projects ------------------------------------------- */}
      {cards.length > 0 ? (
        <section id="ramadan-projects" className="mx-auto max-w-[1280px] scroll-mt-24 px-4 py-16 sm:px-7 lg:py-20">
          <h2 className="m-0 text-center text-[30px] font-bold text-[#065EA4] sm:text-[40px]">{t("projectsTitle")}</h2>
          <p className="mx-auto mt-3 max-w-[620px] text-center text-[15px] leading-[1.9] text-[#5B6475] sm:text-base">
            {t("projectsIntro")}
          </p>
          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c) => (
              <CampaignCard key={c.id} campaign={c} />
            ))}
          </div>
        </section>
      ) : null}

      {/* ---- Zakat al-Fitr ------------------------------------------------- */}
      {fitrah && fitrahUnitUSD != null ? (
        <section className="border-y border-[#D9DEE6] bg-white">
          <div className="mx-auto grid max-w-[1280px] gap-10 px-4 py-16 sm:px-7 lg:grid-cols-[1fr_440px] lg:py-20">
            <div className="flex flex-col justify-center gap-4">
              <h2 className="m-0 text-[30px] font-bold text-[#065EA4] sm:text-[40px]">{t("fitrahTitle")}</h2>
              <p className="m-0 max-w-[520px] text-[15px] leading-[1.9] text-[#5B6475] sm:text-base">{t("fitrahIntro")}</p>
              <p className="m-0 text-sm text-[#5B6475]">
                {t("fitrahPerPerson", { amount: money(fitrahUnitLocal) })}
              </p>
            </div>

            <div className="rounded-[26px] border border-[#D9DEE6] bg-[#F9F9F9] p-6 sm:p-8">
              <label htmlFor="fitrah-people" className="block text-[13px] font-semibold text-[#5B6475]">
                {t("fitrahPeople")}
              </label>
              <div dir="ltr" className="mt-3 flex items-center justify-center gap-3">
                <button
                  type="button"
                  aria-label={t("fitrahFewer")}
                  disabled={people <= 1}
                  onClick={() => setPeople((n) => Math.max(1, n - 1))}
                  className="h-11 w-11 shrink-0 rounded-full border border-[#D9DEE6] bg-white text-xl text-[#065EA4] transition hover:border-[#065EA4] disabled:opacity-40"
                >
                  −
                </button>
                <input
                  id="fitrah-people"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={people}
                  onChange={(e) => {
                    const n = Math.floor(Number(e.target.value));
                    setPeople(Number.isFinite(n) && n > 0 ? Math.min(n, 999) : 1);
                  }}
                  className="w-24 rounded-xl border border-[#D9DEE6] bg-white px-3 py-2.5 text-center text-lg font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  aria-label={t("fitrahMore")}
                  onClick={() => setPeople((n) => Math.min(999, n + 1))}
                  className="h-11 w-11 shrink-0 rounded-full border border-[#D9DEE6] bg-white text-xl text-[#065EA4] transition hover:border-[#065EA4]"
                >
                  +
                </button>
              </div>
              <p className="mt-4 text-center text-sm text-[#5B6475]">{peopleLabel(people)}</p>
              <p className="mt-1 text-center text-2xl font-bold text-[#065EA4]">
                {money(fitrahTotalLocal)}
              </p>
              <button type="button" onClick={payFitrah} disabled={fitrahTotalLocal == null} className={`${CTA} mt-5 h-12 w-full px-5`}>
                {t("fitrahPay")}
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* ---- The last ten nights ------------------------------------------ */}
      {nights.length > 0 && year ? (
        <section className="relative mx-auto max-w-[1280px] px-4 py-16 sm:px-7 lg:py-20">
          <h2 className="m-0 text-center text-[30px] font-bold text-[#065EA4] sm:text-[40px]">{t("nightsTitle")}</h2>
          <p className="mx-auto mt-3 max-w-[640px] text-center text-[15px] leading-[1.9] text-[#5B6475] sm:text-base">
            {t("nightsIntro")}
          </p>
          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {nights.map((n) => {
              const qadr = n.night === QADR_NIGHT;
              return (
                <div
                  key={n.night}
                  className={`relative overflow-hidden rounded-2xl border p-4 text-center ${
                    qadr
                      ? "border-[#F5B544] bg-[#07438C] text-white"
                      : n.odd
                        ? "border-[#065EA4]/30 bg-white"
                        : "border-[#D9DEE6] bg-white/60"
                  }`}
                >
                  {qadr ? <Crescent className="absolute -end-3 -top-3 h-14 w-14 text-white/10" /> : null}
                  <b className={`block text-xl font-bold ${qadr ? "text-[#F5B544]" : "text-[#065EA4]"}`}>
                    {t("night", { night: n.night })}
                  </b>
                  <span className={`mt-1 block text-[13px] ${qadr ? "text-white/80" : "text-[#5B6475]"}`}>
                    {dateLabel(n.startsOn)}
                  </span>
                  {qadr ? (
                    <span className="mt-2 block text-[12px] font-semibold text-[#F5B544]">{t("qadr")}</span>
                  ) : n.odd ? (
                    <span className="mt-2 block text-[12px] text-[#065EA4]/70">{t("oddNight")}</span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <p className="mt-5 text-center text-xs text-[#5B6475]">
            {t("qadrNote", { date: dateLabel(nightStartsOn(year, QADR_NIGHT)) })}
          </p>
        </section>
      ) : null}

      {/* ---- Monthly: sponsorship and iftar -------------------------------- */}
      {monthly.length > 0 ? (
        <section className="border-t border-[#D9DEE6] bg-white">
          <div className="mx-auto max-w-[1280px] px-4 py-16 sm:px-7 lg:py-20">
            <h2 className="m-0 text-center text-[30px] font-bold text-[#065EA4] sm:text-[40px]">{t("monthlyTitle")}</h2>
            <p className="mx-auto mt-3 max-w-[620px] text-center text-[15px] leading-[1.9] text-[#5B6475] sm:text-base">
              {t("monthlyIntro")}
            </p>
            <div className="mx-auto mt-10 grid max-w-[900px] gap-5 sm:grid-cols-2">
              {monthly.map((m) => (
                <div key={m.id} className="flex flex-col gap-3 rounded-[26px] border border-[#D9DEE6] bg-[#F9F9F9] p-6 sm:p-7">
                  <b className="text-xl font-bold text-[#065EA4]">{m.title}</b>
                  {m.unitPriceUSD != null ? (
                    <span className="text-sm text-[#5B6475]">
                      {t("monthlyFrom", { amount: money(localAmount(convertToCurrency(m.unitPriceUSD))) })}
                    </span>
                  ) : null}
                  {/* The monthly option lives on the campaign's own page, where the
                      donation dialog offers it. No second subscription flow here. */}
                  <Link href={`/campaign/${encodeURIComponent(m.slug || m.id)}`} className={`${CTA} mt-auto h-12 px-5`}>
                    {t("monthlyCta")}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {checkoutItems ? (
        <CartPaymentDialog
          isOpen
          onClose={() => setCheckoutItems(null)}
          cartItems={checkoutItems}
          guestMode
          // Fitrah is owed in full to those entitled to it, like zakat: nothing
          // is added on top of it by default.
          teamSupportDefault={0}
          onSuccess={() => setCheckoutItems(null)}
          authCallbackUrl={typeof window !== "undefined" ? window.location.pathname : undefined}
        />
      ) : null}
    </div>
  );
}
