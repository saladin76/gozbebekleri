"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Cookies from "js-cookie";
import {
  isValidCurrencyParam,
  normalizeCurrencyParamToCookie,
} from "@/lib/currency-link";
import {
  CURRENCY_SET_BY_VISITOR,
  CURRENCY_SOURCE_COOKIE,
} from "@/lib/currency/starting-currency";

export const CURRENCY_COOKIE_UPDATED_EVENT = "app:currency-cookie-updated";

/** Lets client UI (e.g. `CurrencySelector`) react without a full page refresh. */
function dispatchCurrencyCookieUpdated(code: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(CURRENCY_COOKIE_UPDATED_EVENT, { detail: { code } })
  );
}

/**
 * Syncs `?currency=` from the URL into the `currency` cookie, then strips the
 * param from the URL so shared links apply the currency silently.
 *
 * It does NOT write a default when there is no param. It used to, and that made
 * three places write the same cookie — this one, the selector, and the edge —
 * with the first to run deciding. The edge owns the first visit now; this owns
 * the link; the selector owns the menu and a later change of language.
 */
export function CurrencyFromUrlSync() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const raw = searchParams.get("currency");
    if (raw && isValidCurrencyParam(raw)) {
      const normalized = normalizeCurrencyParamToCookie(raw);
      // Only a currency they are not already on is a choice: the site puts its
      // own currency into its internal links, and following one chose nothing.
      const wasOn = Cookies.get("currency");
      Cookies.set("currency", normalized, { expires: 365 });
      if (normalized !== wasOn) {
        Cookies.set(CURRENCY_SOURCE_COOKIE, CURRENCY_SET_BY_VISITOR, { expires: 365 });
      }
      dispatchCurrencyCookieUpdated(normalized);

      // Strip ?currency= from the URL so it doesn't persist
      const params = new URLSearchParams(searchParams.toString());
      params.delete("currency");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
      return;
    }
  }, [searchParams, pathname, router]);

  return null;
}
