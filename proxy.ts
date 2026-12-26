import { checkSiteAccess } from "./lib/site-security/request";
import type { NextFetchEvent } from "next/server";
import createIntlMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import {
  ALLOWED_URL_CURRENCIES,
  normalizeCurrencyParamToCookie,
} from '@/lib/currency-link';
import {
  CURRENCY_SET_BY_SITE,
  CURRENCY_SET_BY_VISITOR,
  CURRENCY_SOURCE_COOKIE,
  localeFromPathname,
  startingCurrency,
} from '@/lib/currency/starting-currency';
import { localeForCountry } from '@/lib/geo/country-to-locale';
import { SUPPORTED_LOCALES, DEFAULT_LOCALE } from '@/lib/ported-systems/locales';

// Single source of truth (enabled/public locales) — see `lib/locales.ts`.
const LOCALES = SUPPORTED_LOCALES;
const LOCALE_IN_PATH_RE = new RegExp(`^/(${SUPPORTED_LOCALES.join('|')})(/|$)`);

const intl = createIntlMiddleware({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'always',
});

const CURRENCY_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

/** ISO country code from edge-injected headers (Vercel / Cloudflare). */
function countryFromHeaders(req: NextRequest): string | null {
  const vercel = req.headers.get('x-vercel-ip-country')?.trim().toUpperCase();
  if (vercel && /^[A-Z]{2}$/.test(vercel) && vercel !== 'XX') return vercel;
  const cf = req.headers.get('cf-ipcountry')?.trim().toUpperCase();
  if (cf && /^[A-Z]{2}$/.test(cf) && cf !== 'XX') return cf;
  return null;
}

/**
 * Whether the visitor actually opened this page, as opposed to Next fetching
 * it on their behalf — a prefetched link, or the data for a client-side
 * navigation. Only the first can be the visitor choosing a currency.
 *
 * `Sec-Fetch-Dest` is the browser's own word for it and it is the only signal
 * that was found to survive the trip here. The framework's markers were tried
 * first and measured against production: `purpose: prefetch` arrives, but an
 * `RSC` header, a `Next-Router-Prefetch` header and the `_rsc` query parameter
 * all failed to — `req.nextUrl` has `_rsc` stripped before middleware sees it.
 * They are kept below only as a fallback for a client that sends no
 * `Sec-Fetch-Dest` at all, where a plain request is the safe reading.
 */
function isVisitorNavigation(req: NextRequest) {
  const dest = req.headers.get('sec-fetch-dest');
  if (dest) return dest === 'document';
  return !(
    req.headers.get('purpose') === 'prefetch' ||
    req.headers.has('next-router-prefetch') ||
    req.headers.has('rsc') ||
    req.url.includes('_rsc=')
  );
}

// Runs before SSR so the page renders with `currency` already in cookies —
// otherwise scripts/pixels would fire with the default (USD) before the
// client-side `?currency=` sync catches up.
function localizedResponse(req: NextRequest) {
  const pathname = req.nextUrl.pathname;

  // Locale-less URL (e.g. a share link generated with auto-locale): pick a
  // locale from the visitor's country and redirect. URLs that already include
  // a locale prefix are left alone so explicit choices are never overridden.
  if (!LOCALE_IN_PATH_RE.test(pathname)) {
    const country = countryFromHeaders(req);
    const locale = localeForCountry(country) ?? DEFAULT_LOCALE;
    const url = req.nextUrl.clone();
    url.pathname = pathname === '/' ? `/${locale}` : `/${locale}${pathname}`;
    // The redirect target re-enters this middleware and picks up the currency
    // cookie there, so we don't need to set it on the 307 response.
    return NextResponse.redirect(url);
  }

  const currencyParam = req.nextUrl.searchParams.get('currency');
  const existing = req.cookies.get('currency')?.value ?? null;
  let normalized: string | null = null;
  // Whether what we are about to write is our choice or the visitor's, or
  // whether there is nothing new to record about whose choice it was.
  let source: 'auto' | 'user' | null = null;
  if (currencyParam) {
    const upper = currencyParam.toUpperCase();
    if (ALLOWED_URL_CURRENCIES.has(upper)) {
      normalized = normalizeCurrencyParamToCookie(upper);
      // A link that names a currency is the visitor's choice only when the
      // visitor actually followed it — a donor opening a campaign link priced
      // in euros. Two things that are not that:
      //
      //   - A prefetch. The site writes its own currency into every internal
      //     link and Next fetches those links ahead of any click; on a first
      //     visit a prefetch can also outrun the cookie the page response is
      //     setting, so it sees no currency at all and the link looks like a
      //     decision. This marked every visitor as having chosen within
      //     seconds of arriving, and the language then stopped following them.
      //   - A link naming the currency they already have. Nothing was decided.
      if (isVisitorNavigation(req) && normalized !== existing) source = 'user';
      // Update the request cookies so anything that reads cookies() during SSR
      // (e.g. server-side currency helpers) sees the new value immediately.
      req.cookies.set('currency', normalized);
    }
  }

  // First-visit geo detection: when there's no `?currency=` and no existing
  // cookie, pick a currency based on the visitor's country from edge headers.
  // Never overrides an explicit choice (cookie already set or URL param given).
  if (!normalized && !req.cookies.get('currency')) {
    // The language first, then the country. Reading in Turkish means the lira
    // and reading in Arabic means the dollar, whatever address the request
    // came from — this association's Arabic readers are mostly abroad, and its
    // own country is Turkey, so geo alone put every Arabic visitor on the lira.
    // Every other language still gets the country's currency, as it always has.
    const country = countryFromHeaders(req);
    const chosen = startingCurrency(localeFromPathname(pathname), country);
    normalized = chosen;
    source = 'auto';
    req.cookies.set('currency', normalized);
  }

  const response = intl(req) ?? NextResponse.next();

  if (normalized) {
    response.cookies.set('currency', normalized, {
      maxAge: CURRENCY_COOKIE_MAX_AGE,
      path: '/',
      sameSite: 'lax',
    });
  }

  if (source) {
    response.cookies.set(
      CURRENCY_SOURCE_COOKIE,
      source === 'auto' ? CURRENCY_SET_BY_SITE : CURRENCY_SET_BY_VISITOR,
      { maxAge: CURRENCY_COOKIE_MAX_AGE, path: '/', sameSite: 'lax' },
    );
  }

  return response;
}

export default async function proxy(req: NextRequest, event: NextFetchEvent) {
  const denied = await checkSiteAccess(req, event);
  if (denied) return denied;
  if (/^\/(?:api|dashboard|auth)(?:\/|$)/.test(req.nextUrl.pathname)) return NextResponse.next();
  return localizedResponse(req);
}

export const config = {
  // Catch every public path so locale-less share links also reach the middleware
  // and can be redirected. Excludes: API/Next internals/Vercel internals,
  // the standalone dashboard + auth routes (not localized), and any file with
  // an extension (favicon, images, sitemap.xml, etc.).
  matcher: ['/((?!_next|_vercel|.*\\..*).*)'],
};
