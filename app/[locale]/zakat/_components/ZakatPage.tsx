"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useCurrency } from "@/context/CurrencyContext";
import { AnimatedNumber } from "@/components/motion/AnimatedNumber";
import { showcaseFontVars } from "@/lib/fonts/showcase";

// Stripe + dialog load only when the donor opens checkout. The cart dialog is used
// because one zakat payment can cover several cities at once.
const CartPaymentDialog = dynamic(() => import("@/components/CartPaymentDialog"), { ssr: false });
// Reused as-is from /bank-transfer: same real account data, no duplication.
const BankAccountsBlock = dynamic(() => import("@/app/[locale]/bank-transfer/_components/BankAccountsBlock"), { ssr: false });

export type ZakatDestination = { id: string; title: string; image?: string | null };

type Props = {
  categoryId: string | null;
  categoryName: string;
  categoryImage?: string | null;
  /** Active zakat campaigns, one per country. */
  destinations: ZakatDestination[];
};

const PRESETS_USD = [100, 250, 500];
const DEFAULT_USD = 250;
const NISAB_GOLD_GRAMS = 85;
const RATE = 0.025;
/** Unit costs (USD) used to show what the zakat covers. Keep in sync with the impact config. */
const COST_USD = { meal: 6, water: 4, shelter: 100 };
const PETAL_COLORS = ["#43245E", "#ED6422", "#F5A51F", "#2582C4", "#B42062", "#1F8F42", "#B21E2C", "#0862AA"];
const PETALS = ["purple", "orange", "yellow", "sky", "magenta", "green", "red", "blue", "kids"];
const FIELD_ICONS = [
  "M3 7h18v12H3zM3 11h18M7 15h3",
  "M6 9h12l3 10H3zM9 9V6h6v3",
  "M4 19l5-6 4 3 7-9M15 7h5v5",
  "M4 8l8-4 8 4v10l-8 4-8-4zM4 8l8 4 8-4M12 12v10",
  "M5 12h14",
];

const BRUSH = (
  <svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute -bottom-[.08em] -right-[2%] h-[.3em] w-[104%] overflow-visible">
    <path d="M4 13 C60 5,140 4,196 9" fill="none" stroke="#FC6A1C" strokeWidth="5" strokeLinecap="round" opacity=".85" />
  </svg>
);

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

function Heart({ className = "" }: { className?: string }) {
  return (
    <svg width="17" height="16" viewBox="0 0 24 22" aria-hidden className={`flex-none ${className}`}>
      <path d="M12 21C5 15 1 11 1 6.5A5.5 5.5 0 0 1 12 4a5.5 5.5 0 0 1 11 2.5C23 11 19 15 12 21z" fill="currentColor" />
    </svg>
  );
}

function Arrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="flex-none rtl:rotate-0 ltr:rotate-180">
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

/** Rich-text tags: <or> orange key word with brush underline, <lt> light second tone, <br></br>. */
const or = (c: ReactNode) => (
  <span className="relative inline-block text-[#FC6A1C]">
    {c}
    {BRUSH}
  </span>
);
/**
 * Page-title highlight: orange key word, no brush underline — per the design-integration
 * plan (docs/design-integration/README.md §3.4), the hero <h1> drops the brush stroke used
 * elsewhere on this page. Color only, matching the site's single-highlighted-word rule.
 */
const orNoBrush = (c: ReactNode) => <span className="text-[#FC6A1C]">{c}</span>;
const lt = (c: ReactNode) => <span className="font-medium text-[#1F2842]">{c}</span>;
const ltOnBlue = (c: ReactNode) => <span className="font-medium">{c}</span>;
const sub = (c: ReactNode) => <span className="text-[.7em] font-medium text-[#1F2842]">{c}</span>;
const br = () => <br />;

// #C04E0C (site-action): the live color here used to be #D9520C, which at
// 4.07:1 fails WCAG AA for white button text — see the contrast note in
// lib/design/site-tokens.ts. This is the same shade used site-wide for buttons.
const CTA =
  "flex items-center justify-center gap-2.5 rounded-full bg-[#C04E0C] font-bold text-white shadow-[0_14px_30px_-14px_rgba(192,78,12,.7)] transition hover:brightness-105 disabled:opacity-50";

// categoryId / categoryName / categoryImage are still accepted (the page passes them) but
// are no longer read: every donation now goes to a named city, not to the category.
export default function ZakatPage({ destinations }: Props) {
  const t = useTranslations("ZakatPage");
  const locale = useLocale();
  const { convertToCurrency } = useCurrency();

  const rateInfo = convertToCurrency(1) as { convertedValue: number | null; currency: string | null };
  const rate = rateInfo.convertedValue ?? 1;
  const currency = rateInfo.currency || "USD";
  const nf = useMemo(() => new Intl.NumberFormat(`${locale === "tr" ? "tr-TR" : "en-US"}-u-nu-latn`, { maximumFractionDigits: 0 }), [locale]);
  const money = (v: number) => `${nf.format(Math.round(v))} ${currency}`;
  /** The same figure as `money`, for the two totals the donor watches change. */
  const rolling = (v: number) => (
    <AnimatedNumber value={Math.round(v)} locale={`${locale === "tr" ? "tr-TR" : "en-US"}-u-nu-latn`} suffix={` ${currency}`} />
  );
  // Presets are set in USD and rounded to a clean figure in the donor's currency.
  const niceLocal = (usd: number) => {
    const v = usd * rate;
    const step = v >= 1000 ? 50 : v >= 100 ? 10 : 1;
    return Math.max(step, Math.round(v / step) * step);
  };

  // One destination per zakat campaign. The donor may pick several and give each its own
  // amount; they are paid together in a single transaction through the cart endpoint.
  const dests = destinations;
  const presets = PRESETS_USD.map(niceLocal);
  const defaultAmount = niceLocal(DEFAULT_USD);
  // campaign id -> amount exactly as typed ("" means "use the default"). Key order is pick order.
  const [picks, setPicks] = useState<Record<string, string>>(() => (dests[0] ? { [dests[0].id]: "" } : {}));
  // The row the preset buttons and the calculator write to: the last one touched.
  const [activeId, setActiveId] = useState<string>(dests[0]?.id ?? "");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const payRef = useRef<HTMLDivElement>(null);

  const pickedIds = Object.keys(picks);
  const amountOf = (id: string) => (picks[id] ? Math.max(0, Number(picks[id]) || 0) : defaultAmount);
  // A city left at zero is not charged, so it is not counted or billed either.
  const payableIds = pickedIds.filter((id) => amountOf(id) > 0);
  const total = payableIds.reduce((sum, id) => sum + amountOf(id), 0);
  const canPay = payableIds.length > 0;
  const nameOf = (id: string) => dests.find((d) => d.id === id)?.title ?? "";

  const toggle = (id: string) => {
    const next = { ...picks };
    if (id in next) delete next[id];
    else next[id] = "";
    setPicks(next);
    setActiveId(id in next ? id : Object.keys(next)[0] ?? "");
  };
  const setAmountFor = (id: string, v: string) => setPicks((p) => ({ ...p, [id]: v }));

  // One cart line per chosen city; CartPaymentDialog charges the total once.
  const cartItems = payableIds.map((id) => {
    const d = dests.find((x) => x.id === id);
    const amt = amountOf(id);
    return {
      id: `zakat-${id}`,
      amount: amt,
      amountUSD: rate > 0 ? amt / rate : amt,
      campaign: { id, title: d?.title ?? "", images: d?.image ? [d.image] : [] },
    };
  });

  // Calculator (donor currency).
  const [vals, setVals] = useState<string[]>(["", "", "", "", ""]);
  const [gold, setGold] = useState<string>("");
  const [faq, setFaq] = useState(0);
  const nums = vals.map((v) => Math.max(0, Number(v) || 0));
  const net = Math.max(0, nums[0] + nums[1] + nums[2] + nums[3] - nums[4]);
  const goldPrice = Math.max(0, Number(gold) || 0);
  const nisab = goldPrice * NISAB_GOLD_GRAMS;
  const above = goldPrice ? net >= nisab : null;
  const zakat = above === false ? 0 : net * RATE;
  const zakatUSD = zakat / rate;

  const fields = [0, 1, 2, 3, 4].map((i) => ({ label: t(`calc.f${i}`), hint: t(`calc.h${i}`), icon: FIELD_ICONS[i] }));
  const masarif = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ t: t(`masarif.m${i}`), d: t(`masarif.d${i}`) }));
  const steps = [0, 1, 2, 3].map((i) => ({ t: t(`steps.t${i}`), d: t(`steps.d${i}`) }));
  const faqs = [0, 1, 2, 3, 4].map((i) => ({ q: t(`faq.q${i}`), a: t(`faq.a${i}`) }));

  const usePay = () => {
    // The calculator produces one figure; it lands on the row in focus, which the
    // donor can then split across the other cities by hand.
    const target = activeId || pickedIds[0] || dests[0]?.id || "";
    if (zakat > 0 && target) {
      setPicks((p) => ({ ...p, [target]: String(Math.round(zakat)) }));
      setActiveId(target);
    }
    payRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const openCheckout = () => {
    if (canPay) setCheckoutOpen(true);
  };
  const ctaLabel =
    payableIds.length === 1
      ? t("cta", { amount: money(total), dest: nameOf(payableIds[0]) })
      : t("ctaMulti", { amount: money(total), count: payableIds.length });


  return (
    <div className={`${showcaseFontVars} relative overflow-x-clip bg-[#F9F9F9] pb-24 font-brand text-[#1F2842] lg:pb-0`}>
      {/* Hero: field photo dissolving into the background (brand template K) */}
      <section className="relative border-t border-[#D9DEE6] xl:min-h-[700px]">
        <div className="relative h-[340px] sm:h-[420px] xl:absolute xl:inset-y-0 xl:left-0 xl:h-auto xl:w-[60%] ltr:xl:left-auto ltr:xl:right-0">
          <Image
            src="/zakat/arrival.webp"
            alt=""
            fill
            priority
            sizes="(min-width:1024px) 60vw, 100vw"
            // The fade runs further and in two steps rather than one. A single
            // ramp ending at 45% left a visible seam down the middle of the
            // hero, and the photo read as a panel pasted beside the words
            // instead of the ground they stand on.
            className="object-cover [mask-image:linear-gradient(to_bottom,#000_50%,rgba(0,0,0,.35)_80%,transparent)] [object-position:30%_35%] xl:[mask-image:linear-gradient(to_left,transparent_2%,rgba(0,0,0,.55)_34%,#000_66%)] ltr:xl:[mask-image:linear-gradient(to_right,transparent_2%,rgba(0,0,0,.55)_34%,#000_66%)]"
          />
          {/* Settles the photo into the page at top and bottom, so neither the
              navbar nor the section below it meets a hard edge of tent canvas. */}
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#F9F9F9] via-transparent to-transparent to-45%" />
          <div aria-hidden className="absolute inset-x-0 top-0 hidden h-28 bg-gradient-to-b from-[#F9F9F9] to-transparent xl:block" />
        </div>
        <StarPattern id="zk-hero" className="bottom-0 right-0 h-[220px] w-[300px]" />
        <div className="relative mx-auto -mt-12 flex max-w-[1280px] flex-wrap items-center gap-10 px-4 pb-16 sm:px-7 xl:mt-0 lg:gap-14 lg:pb-20 xl:py-[96px]">
          <div className="relative flex min-w-0 flex-[1_1_480px] flex-col gap-6">
            {/* Tighter leading and a hair of negative tracking: at 70px the
                default spacing let the two lines drift apart and the headline
                stopped reading as one thought. */}
            <h1 className="relative text-[42px] font-bold leading-[1.14] tracking-[-0.01em] text-[#065EA4] sm:text-[56px] lg:text-[70px]">{t.rich("title", { or: orNoBrush, sub, br })}</h1>
            <p className="relative m-0 max-w-[470px] text-base font-normal leading-[1.9] text-[#5B6475] sm:text-[19px]">{t("intro")}</p>
            {/* A rule above the figures gives them a floor to sit on; they were
                loose numerals hanging under the paragraph. */}
            <div className="relative mt-3 grid grid-cols-3 gap-2.5 border-t border-[#D9DEE6] pt-6 sm:flex sm:gap-0">
              {[
                [String(dests.length), t("stat1")],
                ["2.5%", t("stat2")],
                ["8", t("stat3")],
              ].map(([k, l], i) => (
                <div key={l} className={i < 2 ? "sm:me-[34px] sm:border-e sm:border-[#D9DEE6] sm:pe-[34px]" : ""}>
                  <b dir="ltr" className="block text-[30px] font-bold leading-[1.1] text-[#065EA4] sm:text-[40px]">
                    {k}
                  </b>
                  <div className="mt-1 text-[13px] leading-snug text-[#5B6475] sm:text-sm">{l}</div>
                </div>
              ))}
            </div>
          </div>

          <div
            ref={payRef}
            /* One card, one radius scale, one border weight.
               What was here read as a form rather than as a payment panel: a
               gradient hairline across the top, chips with tick circles for the
               destinations, a pill-shaped number field inside a rounded row
               inside a rounded card — three radii and four border colours — and
               the preset amounts floating underneath, detached from the field
               they fill. */
            className="relative flex min-w-0 flex-[0_1_470px] flex-col overflow-hidden rounded-3xl border border-[#D9DEE6] bg-white shadow-[0_2px_8px_-2px_rgba(7,67,140,.08),0_30px_60px_-30px_rgba(7,67,140,.3)]"
          >
            {/* A solid masthead, like the one on the association's receipt. */}
            <div className="flex items-center justify-between gap-3 bg-[#065EA4] px-5 py-4 sm:px-7">
              <b className="text-[21px] font-bold leading-tight text-white sm:text-[23px]">{t("payTitle")}</b>
              <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11.5px] font-semibold text-white">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <rect x="4" y="11" width="16" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                {t("secure")}
              </span>
            </div>

            <div className="flex flex-col gap-6 p-5 sm:p-7">
              <div className="flex flex-col gap-3">
                <span className="text-[12px] font-bold uppercase tracking-[.12em] text-[#5B6475]">{t("destination")}</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {dests.map((d) => {
                    const on = d.id in picks;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggle(d.id)}
                        title={d.title}
                        /* No tick circle: the filled state is the tick. An
                           always-drawn empty ring beside every option is what
                           made six buttons read as a questionnaire. */
                        className={`flex min-h-[48px] items-center justify-center rounded-xl border px-2 text-[14px] leading-tight transition ${
                          on
                            ? "border-[#065EA4] bg-[#065EA4] font-bold text-white shadow-[0_6px_16px_-8px_rgba(6,94,164,.9)]"
                            : "border-[#D9DEE6] bg-white font-semibold text-[#1F2842] hover:border-[#065EA4] hover:bg-[#F7FAFD]"
                        }`}
                      >
                        {d.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-w-0 flex-col gap-3">
                <span className="text-[12px] font-bold uppercase tracking-[.12em] text-[#5B6475]">{t("amount")}</span>
                {pickedIds.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#D9DEE6] bg-[#FAFBFD] px-4 py-6 text-center text-[13.5px] text-[#5B6475]">{t("pickHint")}</p>
                ) : (
                  <>
                    {/* One row per chosen city. The figure is the largest thing
                        in the row, because it is the thing being decided. */}
                    <div className="flex flex-col gap-2">
                      {pickedIds.map((id) => (
                        <div
                          key={id}
                          className={`flex min-w-0 items-center gap-3 rounded-xl border px-4 py-2.5 transition ${
                            id === activeId ? "border-[#065EA4] bg-[#F7FAFD] ring-1 ring-[#065EA4]/25" : "border-[#D9DEE6] bg-white"
                          }`}
                        >
                          <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-[#1F2842]">{nameOf(id)}</span>
                          <label className="flex min-w-0 flex-none items-baseline gap-1.5">
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              value={picks[id] === "" ? defaultAmount : picks[id]}
                              onChange={(e) => setAmountFor(id, e.target.value)}
                              onFocus={() => setActiveId(id)}
                              aria-label={t("amountFor", { city: nameOf(id), currency })}
                              dir="ltr"
                              className="w-[92px] min-w-0 border-0 bg-transparent h-9 p-0 text-right text-[26px] font-bold leading-9 text-[#1F2842] tabular-nums outline-none"
                            />
                            <b className="text-[12px] font-bold text-[#5B6475]">{currency}</b>
                          </label>
                          <button
                            type="button"
                            onClick={() => toggle(id)}
                            aria-label={t("removeCity", { city: nameOf(id) })}
                            className="flex h-7 w-7 flex-none items-center justify-center rounded-lg text-[#9AA3B2] transition hover:bg-[#F0F2F5] hover:text-[#1F2842]"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                              <path d="M6 6l12 12M18 6L6 18" />
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* The presets are one control, divided — not four loose
                        pills floating under the field they write to. */}
                    <div className="flex overflow-hidden rounded-xl border border-[#D9DEE6]">
                      {presets.map((v, i) => {
                        const on = !!activeId && amountOf(activeId) === v;
                        return (
                          <button
                            key={v}
                            type="button"
                            onClick={() => activeId && setAmountFor(activeId, String(v))}
                            aria-pressed={on}
                            className={`h-[46px] flex-1 text-[15px] tabular-nums transition ${i > 0 ? "border-s border-[#D9DEE6]" : ""} ${
                              on ? "bg-[#065EA4] font-bold text-white" : "bg-white font-semibold text-[#1F2842] hover:bg-[#F2F7FC]"
                            }`}
                          >
                            <bdi>{nf.format(v)}</bdi>
                          </button>
                        );
                      })}
                    </div>

                    {payableIds.length > 1 && (
                      <div className="flex items-center justify-between border-t-2 border-[#1F2842] pt-3">
                        <span className="text-[13px] font-bold text-[#1F2842]">{t("total")}</span>
                        <b dir="ltr" className="text-[22px] font-bold tabular-nums text-[#C0392B]">{rolling(total)}</b>
                      </div>
                    )}
                  </>
                )}
              </div>

              <button type="button" onClick={openCheckout} disabled={!canPay} className={`${CTA} min-h-[58px] px-4 py-3 text-[17px] leading-snug`}>
                <Heart />
                <span className="text-center">{ctaLabel}</span>
                <Arrow />
              </button>
            </div>

            {/* The assurances sit on their own footing rather than as grey text
                trailing off the bottom of the card. */}
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-[#E6EBF1] bg-[#FAFBFD] px-5 py-3 text-[12.5px] text-[#5B6475]">
              <span className="flex items-center gap-1.5">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#065EA4" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />
                </svg>
                {t("receipt")}
              </span>
              <a href="#zakat-calc" className="font-bold text-[#065EA4] underline-offset-4 hover:underline">
                {t("toCalc")}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Eight categories: the logo's eight petals as an infographic */}
      <section className="border-y border-[#D9DEE6] bg-white py-20 lg:py-[110px]">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-7">
          <div className="flex flex-col items-center gap-4 text-center">
            <h2 className="text-[34px] font-bold leading-[1.25] text-[#065EA4] sm:text-[56px]">{t.rich("masarifTitle", { or })}</h2>
            <div aria-hidden className="flex w-[220px] items-center gap-3">
              <span className="h-px flex-1 bg-[#D9DEE6]" />
              <Heart className="h-[13px] w-[14px] text-[#FC6A1C]" />
              <span className="h-px flex-1 bg-[#D9DEE6]" />
            </div>
            <p lang="ar" dir="rtl" className="m-0 max-w-[1120px] font-[family-name:var(--font-verse)] text-[22px] leading-[1.9] text-[#07438C] sm:text-[27px]">
              ﴿إِنَّمَا الصَّدَقَاتُ لِلْفُقَرَاءِ وَالْمَسَاكِينِ وَالْعَامِلِينَ عَلَيْهَا وَالْمُؤَلَّفَةِ قُلُوبُهُمْ وَفِي الرِّقَابِ وَالْغَارِمِينَ وَفِي سَبِيلِ اللَّهِ وَابْنِ السَّبِيلِ﴾{" "}
              <span className="font-brand text-sm text-[#5B6475]">{t("ayahRef")}</span>
            </p>
          </div>
          <div className="relative mt-10 xl:h-[760px]">
            <div className="relative mx-auto mb-10 h-[240px] w-[240px] sm:h-[300px] sm:w-[300px] xl:absolute xl:left-1/2 xl:top-1/2 xl:mb-0 xl:h-[360px] xl:w-[360px] xl:-translate-x-1/2 xl:-translate-y-1/2">
              <div className="absolute -inset-[40px] rounded-full border border-[#D9DEE6] xl:-inset-[70px]" />
              <div className="absolute -inset-3.5 rounded-full bg-white shadow-[0_40px_80px_-40px_rgba(7,67,140,.35)]" />
              {PETALS.map((p) => (
                <Image key={p} src={`/impact/petals/${p}.webp`} alt="" fill sizes="360px" className="!inset-[6%] !h-[88%] !w-[88%] object-contain" />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 xl:block">
              {masarif.map((m, i) => {
                const a = (i * Math.PI) / 4;
                const x = 50 + 41 * Math.sin(a);
                const y = 50 - 43 * Math.cos(a);
                return (
                  <div
                    key={i}
                    className="flex flex-col gap-1.5 rounded-[20px] border border-[#D9DEE6] bg-white p-3.5 shadow-[0_20px_40px_-30px_rgba(7,67,140,.35)] xl:absolute xl:w-[236px] xl:-translate-x-1/2 xl:-translate-y-1/2 xl:px-[18px] xl:py-4 xl:[left:var(--x)] xl:[top:var(--y)]"
                    style={{ ["--x" as string]: `${x.toFixed(1)}%`, ["--y" as string]: `${y.toFixed(1)}%` }}
                  >
                    <span
                      className="self-start text-[13px] font-bold leading-none tracking-[1.5px] text-[var(--c)] [border-inline-start:3px_solid_var(--c)] ps-2"
                      style={{ ["--c" as string]: PETAL_COLORS[i] }}
                    >
                      0{i + 1}
                    </span>
                    <b className="text-lg font-semibold xl:text-[19px]">{m.t}</b>
                    <span className="text-[13.5px] font-normal leading-[1.65] text-[#5B6475] xl:text-sm">{m.d}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Journey */}
      <section className="mx-auto mt-20 max-w-[1280px] px-3 sm:px-7 lg:mt-[110px]">
        <div className="relative flex flex-wrap items-center gap-8 overflow-hidden rounded-[32px] bg-[#07438C] p-6 text-white sm:rounded-[40px] sm:p-10 lg:gap-[52px] lg:p-16">
          <StarPattern id="zk-jr" stroke="#fff" className="bottom-0 left-0 h-[300px] w-[300px]" />
          {/* The photograph is 830×610 — a landscape frame holding a volunteer,
              a box and the child receiving it. It was being poured into a tall
              arch 300px wide and 470px high with a 220px radius: at that crop
              the frame kept the sleeve and cut away the child's face, which is
              the only part of the picture that carries the section. Wider,
              shorter, and a gentler arch, with the crop centred on her. */}
          <div className="relative h-[320px] min-w-0 flex-[1_1_420px] overflow-hidden rounded-[120px_120px_28px_28px] border-[6px] border-white/[.14] lg:h-[430px] lg:rounded-[150px_150px_32px_32px]">
            <Image src="/zakat/journey.webp" alt={t("journeyAlt")} fill sizes="(min-width:1024px) 520px, 92vw" className="object-cover [object-position:58%_28%]" />
          </div>
          <div className="relative flex min-w-0 flex-[1.6_1_440px] flex-col gap-6">
            <h2 className="text-[34px] font-bold leading-[1.25] sm:text-[52px]">{t.rich("journeyTitle", { lt: ltOnBlue })}</h2>
            {steps.map((s, i) => (
              <div key={i} className="flex items-start gap-5 border-b border-white/[.16] pb-[18px]">
                <span className="grid h-[50px] w-[50px] flex-none place-items-center rounded-full border border-white/45 text-[19px] font-semibold">{i + 1}</span>
                <div className="flex flex-col gap-1 pt-1">
                  <b className="text-[19px] font-semibold">{s.t}</b>
                  <span className="text-[15.5px] font-normal leading-[1.7] text-[#BFD6EE]">{s.d}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto mt-20 max-w-[920px] px-4 sm:px-7 lg:mt-[110px]">
        <div className="mb-8 flex flex-col items-center gap-4 text-center">
          <h2 className="text-[34px] font-bold text-[#065EA4] sm:text-[52px]">{t.rich("faqTitle", { lt })}</h2>
        </div>
        <div className="border-t border-[#D9DEE6]">
          {faqs.map((f, i) => {
            const open = faq === i;
            return (
              <div key={i} className="border-b border-[#D9DEE6]">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setFaq(open ? -1 : i)}
                  className="flex w-full items-center justify-between gap-4 px-1 py-6 text-start text-[17px] font-medium sm:text-[19px]"
                >
                  <span>{f.q}</span>
                  <span
                    aria-hidden
                    className={`grid h-[34px] w-[34px] flex-none place-items-center rounded-full border border-[#065EA4] text-xl ${open ? "bg-[#065EA4] text-white" : "bg-white text-[#065EA4]"}`}
                  >
                    {open ? "−" : "+"}
                  </span>
                </button>
                {open && <p className="m-0 px-1 pb-6 text-base font-normal leading-[1.9] text-[#5B6475]">{f.a}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {/* Direct bank transfer — an offline alternative to the card/online flow above.
          Reuses the same BankAccountsBlock shown on /bank-transfer: no new account data. */}
      <section className="mx-auto mt-20 max-w-[920px] px-4 sm:px-7 lg:mt-[110px]">
        <div className="mb-2 flex flex-col items-center gap-2 text-center">
          <h2 className="text-[34px] font-bold text-[#065EA4] sm:text-[52px]">{t("bankTransferTitle")}</h2>
          <p className="m-0 max-w-[560px] text-base font-normal leading-[1.9] text-[#5B6475]">{t("bankTransferIntro")}</p>
        </div>
        <BankAccountsBlock />
      </section>

      {/* Calculator — last, by design */}
      <section id="zakat-calc" className="mx-auto mt-20 max-w-[1280px] scroll-mt-24 px-3 pb-20 sm:px-7 lg:mt-[120px] lg:pb-28">
        <div className="relative overflow-hidden rounded-[32px] bg-[#EEF4FB] p-5 sm:rounded-[40px] sm:p-10 lg:p-[60px]">
          <div className="relative mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-3.5">
              <h2 className="text-[34px] font-bold text-[#065EA4] sm:text-[54px]">{t.rich("calcTitle", { lt })}</h2>
            </div>
            <p className="m-0 max-w-[420px] text-base font-normal leading-[1.8] text-[#5B6475]">{t("calcIntro", { currency })}</p>
          </div>
          <div className="relative flex flex-wrap items-start gap-7">
            <div className="flex min-w-0 flex-[1_1_520px] flex-col">
              {fields.map((f, i) => (
                <label key={i} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-[#D2DEEC] py-[18px]">
                  <span className="grid h-[46px] w-[46px] flex-none place-items-center rounded-full bg-white">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#065EA4" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d={f.icon} />
                    </svg>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="text-[17px] font-medium">{f.label}</b>
                    <span className="text-[13.5px] font-normal text-[#5B6475]">{f.hint}</span>
                  </span>
                  <span className="flex h-[52px] w-full items-center gap-2 rounded-full border border-[#D9DEE6] bg-white px-[18px] focus-within:border-[#065EA4] sm:w-[220px]">
                    <b className="text-[13px] text-[#065EA4]">{i === 4 ? "−" : currency}</b>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      placeholder="0"
                      value={vals[i]}
                      onChange={(e) => setVals((v) => v.map((x, j) => (j === i ? e.target.value : x)))}
                      className="min-w-0 flex-1 border-0 bg-transparent text-left text-lg font-semibold text-[#1F2842] outline-none placeholder:text-[#1F2842]/30"
                    />
                  </span>
                </label>
              ))}
              <label className="flex flex-wrap items-center gap-3 pt-5 text-[14.5px] text-[#5B6475]">
                {t("goldPrice", { currency })}
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={gold}
                  onChange={(e) => setGold(e.target.value)}
                  placeholder={t("goldPlaceholder")}
                  className="h-[46px] w-[170px] rounded-full border border-[#D9DEE6] bg-white px-4 text-base font-semibold text-[#1F2842] outline-none placeholder:font-normal placeholder:text-[#5B6475]/70 focus:border-[#065EA4]"
                />
                <span className="text-[13px]">{t("nisabNote", { grams: NISAB_GOLD_GRAMS })}</span>
              </label>
            </div>

            <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-3.5">
              <div className="flex flex-col gap-3.5 rounded-[30px] bg-[#065EA4] p-6 text-white shadow-[0_40px_70px_-40px_rgba(7,67,140,.6)] sm:p-8">
                <div className="flex justify-between text-[15px] text-[#BFD6EE]">
                  <span>{t("net")}</span>
                  <b className="font-medium text-white">
                    <bdi>{money(net)}</bdi>
                  </b>
                </div>
                <div className="flex justify-between text-[15px] text-[#BFD6EE]">
                  <span>{t("nisab")}</span>
                  <b className="font-medium text-white">
                    <bdi>{goldPrice ? money(nisab) : t("nisabGrams", { grams: NISAB_GOLD_GRAMS })}</bdi>
                  </b>
                </div>
                <div className="h-px bg-white/20" />
                <span className="text-[15px] text-[#BFD6EE]">
                  {t("due")} <bdi dir="ltr">(2.5%)</bdi>
                </span>
                <b className="text-[44px] font-normal leading-none sm:text-[64px]">
                  <bdi>{rolling(zakat)}</bdi>
                </b>
                <span className={`rounded-[14px] px-3.5 py-2.5 text-sm ${above === null ? "bg-white/10 text-[#DCE8F5]" : above ? "bg-white/[.16] text-white" : "bg-[#FC6A1C]/20 text-[#FFE2D2]"}`}>
                  {above === null ? t("statusNeedGold") : above ? t("statusAbove") : t("statusBelow")}
                </span>
                <button
                  type="button"
                  onClick={usePay}
                  disabled={zakat <= 0}
                  className="mt-1.5 h-[58px] rounded-full bg-white text-[17px] font-bold text-[#065EA4] transition hover:bg-[#EEF4FB] disabled:opacity-50"
                >
                  {t("usePay")}
                </button>
              </div>
              <div className="flex flex-col gap-3 rounded-[24px] border border-[#D9DEE6] bg-white px-[22px] py-5">
                <b className="text-[15px] font-semibold text-[#065EA4]">{t("coversTitle")}</b>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      [zakatUSD / COST_USD.meal, t("covMeal")],
                      [zakatUSD / COST_USD.water, t("covWater")],
                      [zakatUSD / COST_USD.shelter, t("covShelter")],
                    ] as const
                  ).map(([n, l]) => (
                    <div key={l} className="flex flex-col">
                      <b className="text-[28px] font-normal">{nf.format(Math.floor(n))}</b>
                      <span className="text-[13px] text-[#5B6475]">{l}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile sticky pay bar (hidden while checkout is open so it never covers the dialog) */}
      <div className={`fixed inset-x-0 bottom-0 z-[900] ${checkoutOpen ? "hidden" : "flex"} items-center justify-between gap-3 border-t border-[#D9DEE6] bg-white/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_30px_-18px_rgba(7,67,140,.4)] backdrop-blur lg:hidden`}>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-xs text-[#5B6475]">
            {payableIds.length === 0 ? t("pickHint") : payableIds.length === 1 ? nameOf(payableIds[0]) : t("cities", { count: payableIds.length })}
          </span>
          <b dir="ltr" className="truncate text-right text-lg font-semibold text-[#065EA4]">
            {money(total)}
          </b>
        </div>
        <button type="button" onClick={openCheckout} disabled={!canPay} className={`${CTA} h-12 flex-none px-5`}>
          <Heart />
          {t("payTitle")}
        </button>
      </div>

      {checkoutOpen && (
        // One charge covering every chosen city. teamSupportDefault={0} keeps the
        // zakat itself whole: nothing is added on top of it by default.
        <CartPaymentDialog
          isOpen
          onClose={() => setCheckoutOpen(false)}
          cartItems={cartItems}
          guestMode
          teamSupportDefault={0}
          onSuccess={() => setCheckoutOpen(false)}
          authCallbackUrl={typeof window !== "undefined" ? window.location.pathname : undefined}
        />
      )}
    </div>
  );
}
