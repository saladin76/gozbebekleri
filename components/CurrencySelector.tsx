"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Cookies from "js-cookie";
import { ChevronDown } from "lucide-react";
import {
  isValidCurrencyParam,
  normalizeCurrencyParamToCookie,
} from "@/lib/currency-link";
import { PUBLIC_CURRENCY_OPTIONS, SUPPORTED_CURRENCY_OPTIONS } from "@/lib/supported-currencies";
import { countryWouldDecide, startingCurrency } from "@/lib/currency/starting-currency";
import { AUTO_CURRENCY_COOKIE, CURRENCY_COOKIE_UPDATED_EVENT } from "@/components/CurrencyFromUrlSync";

export const DEFAULT_CURRENCY_CODE = "DEFAULT";

const currencies = [
  { code: DEFAULT_CURRENCY_CODE, symbol: "•", name: "Default" },
  ...PUBLIC_CURRENCY_OPTIONS,
];

const CACHE_KEY = "cachedExchangeRates";
const CACHE_DURATION = 50 * 60 * 1000;

type CurrencySelectorProps = {
  showDefaultCurrencyOption?: boolean;
  onDark?: boolean;
};

/**
 * Set by us rather than by the visitor. While this is present the starting
 * currency follows the language, so somebody who switches the site to Turkish
 * without ever opening this menu moves to the lira with it. The moment they
 * pick a currency themselves it is removed and their choice is final.
 */
const AUTO_COOKIE = AUTO_CURRENCY_COOKIE;

function CurrencySelectorInner({
  showDefaultCurrencyOption = false,
  onDark = true,
}: CurrencySelectorProps) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  // Read off the URL rather than through next-intl: this component is also
  // mounted in the dashboard shell, which is outside the intl provider.
  const localeFromPath = (pathname || "/").split("/")[1] || "";
  const [selectedCurrency, setSelectedCurrency] = useState(
    showDefaultCurrencyOption ? DEFAULT_CURRENCY_CODE : "USD"
  );
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const visibleCurrencies = showDefaultCurrencyOption
    ? currencies
    : currencies.filter((c) => c.code !== DEFAULT_CURRENCY_CODE);


  const adoptStartingCurrency = useCallback((next: string, previous?: string) => {
    Cookies.set("currency", next, { expires: 365 });
    Cookies.set(AUTO_COOKIE, "1", { expires: 365 });
    setSelectedCurrency(next);
    if (previous && previous !== next) {
      // Prices on screen were drawn in the old currency; tell them to redraw
      // rather than leaving the menu and the amounts disagreeing.
      window.dispatchEvent(
        new CustomEvent(CURRENCY_COOKIE_UPDATED_EVENT, { detail: { code: next } })
      );
    }
  }, []);

  /**
   * Ask the site where the visitor is, for a language that names no currency.
   * The lookup is our own endpoint, so their address never leaves our servers,
   * and the answer is dropped if they have chosen a currency meanwhile.
   */
  const askedCountry = useRef(false);
  const askCountry = useCallback(
    (current: string) => {
      if (askedCountry.current) return;
      askedCountry.current = true;
      fetch("/api/geo/client")
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          const next = startingCurrency(localeFromPath, data?.country_code);
          if (next === current) return;
          if (Cookies.get(AUTO_COOKIE) !== "1") return;
          adoptStartingCurrency(next, current);
        })
        .catch(() => {
          // No country, no change: what the language gave us stands.
        });
    },
    [localeFromPath, adoptStartingCurrency]
  );

  const applyCookieToUi = useCallback(
    (saved: string | undefined) => {
      if (!showDefaultCurrencyOption) {
        const fromLanguage = startingCurrency(localeFromPath);
        const neverChosen = !saved || saved === DEFAULT_CURRENCY_CODE;
        // A visitor we started off ourselves keeps following the language.
        // One who picked a currency has no auto marker and is left alone —
        // including everyone from before this existed, whose cookie predates
        // the marker and must not be overwritten on their next visit.
        const weSetIt = Cookies.get(AUTO_COOKIE) === "1";
        if (neverChosen || (weSetIt && saved !== fromLanguage)) {
          adoptStartingCurrency(fromLanguage, saved);
          // English, French and the rest name no currency of their own, so for
          // those the country is asked — and only then, which keeps the Arabic
          // and Turkish sites, nearly all of the traffic, free of the lookup.
          if (countryWouldDecide(localeFromPath)) askCountry(fromLanguage);
          return;
        }
        setSelectedCurrency(saved);
        return;
      }
      setSelectedCurrency(saved || DEFAULT_CURRENCY_CODE);
    },
    [showDefaultCurrencyOption, localeFromPath, adoptStartingCurrency, askCountry]
  );

  /** URL param wins; then cookie. Keeps selector in sync on client navigations (?currency=). */
  const syncFromUrlAndCookie = useCallback(() => {
    const raw = searchParams.get("currency");
    if (raw && isValidCurrencyParam(raw)) {
      const normalized = normalizeCurrencyParamToCookie(raw);
      if (!showDefaultCurrencyOption && normalized === DEFAULT_CURRENCY_CODE) {
        Cookies.set("currency", "USD", { expires: 365 });
        setSelectedCurrency("USD");
        return;
      }
      Cookies.set("currency", normalized, { expires: 365 });
      // A link that names a currency is a choice as much as the menu is.
      Cookies.remove(AUTO_COOKIE);
      setSelectedCurrency(normalized);
      return;
    }
    applyCookieToUi(Cookies.get("currency"));
  }, [searchParams, showDefaultCurrencyOption, applyCookieToUi]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    syncFromUrlAndCookie();
  }, [syncFromUrlAndCookie]);

  useEffect(() => {
    const onExternalCookie = (e: Event) => {
      const code = (e as CustomEvent<{ code?: string }>).detail?.code;
      if (!code || !isValidCurrencyParam(code)) return;
      const normalized = normalizeCurrencyParamToCookie(code);
      if (!showDefaultCurrencyOption && normalized === DEFAULT_CURRENCY_CODE) {
        Cookies.set("currency", "USD", { expires: 365 });
        setSelectedCurrency("USD");
        return;
      }
      setSelectedCurrency(normalized);
    };
    window.addEventListener(CURRENCY_COOKIE_UPDATED_EVENT, onExternalCookie);
    return () => window.removeEventListener(CURRENCY_COOKIE_UPDATED_EVENT, onExternalCookie);
  }, [showDefaultCurrencyOption]);

  useEffect(() => {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const { rates, timestamp } = JSON.parse(cached);
      if (Date.now() - timestamp < CACHE_DURATION) {
        setExchangeRates(rates);
        return;
      }
    }
    fetch("/api/exchange/rates", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.result === "success" && (data.conversion_rates || data.rates)) {
          const rates = (data.conversion_rates || data.rates) as Record<string, number>;
          setExchangeRates(rates);
          const updated = data.time_last_update_utc || data.updatedAt || new Date().toISOString();
          localStorage.setItem(
            CACHE_KEY,
            JSON.stringify({
              rates,
              timestamp: Date.now(),
              time_last_update_utc: updated,
            })
          );
        }
      })
      .catch(console.error);
  }, []);

  const handleChange = (code: string) => {
    setSelectedCurrency(code);
    Cookies.set("currency", code, { expires: 365 });
    // Theirs now, so the language stops deciding it.
    Cookies.remove(AUTO_COOKIE);
    setOpen(false);
    window.location.reload();
  };

  const current =
    visibleCurrencies.find((c) => c.code === selectedCurrency) ??
    SUPPORTED_CURRENCY_OPTIONS.find((c) => c.code === selectedCurrency) ??
    visibleCurrencies.find((c) => c.code === "USD");

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 px-2 py-1 rounded-md transition-colors text-sm font-medium ${
          onDark
            ? "text-white/90 hover:text-white hover:bg-white/10"
            : "text-gray-700 hover:text-[#025EB8] hover:bg-gray-100"
        }`}
      >
        <span className="font-bold">{current?.symbol}</span>
        <span>
          {current?.code === DEFAULT_CURRENCY_CODE ? "Default" : selectedCurrency}
        </span>
        <ChevronDown
          className={`w-3 h-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-44 rounded-xl border border-gray-100 bg-white shadow-lg overflow-hidden">
          {visibleCurrencies.map((curr) => (
            <button
              key={curr.code}
              type="button"
              onClick={() => handleChange(curr.code)}
              className={`flex w-full items-center justify-between px-4 py-2.5 text-sm transition-colors
                ${
                  selectedCurrency === curr.code
                    ? "bg-blue-50 text-[#025EB8] font-semibold"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
            >
              <span>{curr.name}</span>
              <span className="font-bold text-xs">{curr.symbol}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CurrencySelectorFallback({ onDark = true }: { onDark?: boolean }) {
  return (
    <div
      className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-sm font-medium min-h-[28px] min-w-[52px] ${
        onDark ? "text-white/50" : "text-gray-400"
      }`}
      aria-hidden
    >
      <span className="inline-block h-3 w-8 rounded bg-current opacity-30" />
    </div>
  );
}

export default function CurrencySelector(props: CurrencySelectorProps) {
  return (
    <Suspense fallback={<CurrencySelectorFallback onDark={props.onDark} />}>
      <CurrencySelectorInner {...props} />
    </Suspense>
  );
}
