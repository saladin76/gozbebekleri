"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Cookies from "js-cookie";
import {
  isValidCurrencyParam,
  normalizeCurrencyParamToCookie,
} from "@/lib/currency-link";

export const CURRENCY_COOKIE_UPDATED_EVENT = "app:currency-cookie-updated";

/**
 * Where we record that a currency was picked by this site and not by the
 * visitor. It lives in localStorage rather than in a cookie: it is a note to
 * the interface about whose decision the currency was, the server never reads
 * it, and as a cookie it did not survive on production — the currency cookie
 * landed and this one was gone by the time the page settled, which left the
 * Turkish site stuck on whatever currency the visitor first arrived with.
 */
export const CURRENCY_CHOSEN_BY_SITE_KEY = "currency:setBySite";

/** Reading and writing it from either component, and never throwing: Safari in
 *  private mode denies localStorage outright, and a currency menu is not worth
 *  taking the page down for. */
export function currencyWasSetBySite(): boolean {
  try {
    return window.localStorage.getItem(CURRENCY_CHOSEN_BY_SITE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markCurrencySetBySite(bySite: boolean) {
  try {
    if (bySite) window.localStorage.setItem(CURRENCY_CHOSEN_BY_SITE_KEY, "1");
    else window.localStorage.removeItem(CURRENCY_CHOSEN_BY_SITE_KEY);
  } catch {
    // Denied storage: the visitor simply keeps the currency they land on.
  }
}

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
 * two components race to write the same cookie: this one wrote USD, and
 * `CurrencySelector` — which decides the starting currency from the language
 * and the country — found a cookie already there and left it alone, because a
 * cookie with no mark beside it means the visitor chose it themselves.
 * The Turkish site shipped showing dollars for exactly that reason. The
 * selector mounts in the navbar of every public page, so the default is covered
 * there, in one place, with the marker that says we set it.
 */
export function CurrencyFromUrlSync() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const raw = searchParams.get("currency");
    if (raw && isValidCurrencyParam(raw)) {
      const normalized = normalizeCurrencyParamToCookie(raw);
      Cookies.set("currency", normalized, { expires: 365 });
      // A link that names a currency is the visitor's choice, so the language
      // stops deciding it from here on.
      markCurrencySetBySite(false);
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
