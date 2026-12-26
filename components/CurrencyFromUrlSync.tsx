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
 * Marks a currency this site picked rather than the visitor. Defined here with
 * the event so both writers of the cookie agree on the name.
 */
export const AUTO_CURRENCY_COOKIE = "currency_auto";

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
 * cookie with no `currency_auto` marker beside it means the visitor chose it.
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
      Cookies.remove(AUTO_CURRENCY_COOKIE);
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
