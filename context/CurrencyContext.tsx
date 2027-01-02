'use client'
import React, { createContext, useContext, useSyncExternalStore } from 'react';
import useCurrencyConverter from '@/hooks/useCurrencyConverter';
import { getCurrency, CURRENCY_SYMBOLS } from '@/hooks/useCampaignValue';
import { beforeHydration } from '@/lib/currency-hydration';

const CurrencyContext = createContext<any>(null);

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const currencyConverter = useCurrencyConverter();

  return (
    <CurrencyContext.Provider value={currencyConverter}>
      {children}
    </CurrencyContext.Provider>
  );
};

const neverChanges = () => () => {};

/**
 * The server cannot see the currency cookie, so it always renders dollars.
 * Parts of a page hydrate at different moments, and one that hydrated after the
 * cookie and the rates were known used to render lira over dollar markup, which
 * React answers by throwing that part away and building it again (error 418).
 *
 * So each consumer decides for itself: while it is hydrating it repeats what the
 * server said, then re-renders with the real currency before anything is painted.
 * A component that mounts in the browser, such as a payment dialog, never
 * hydrates and has the real currency from its first render.
 */
export const useCurrency = () => {
  const context = useContext(CurrencyContext);
  const hydrated = useSyncExternalStore(neverChanges, () => true, () => false);
  if (!context) {
    throw new Error("useCurrency must be used within a CurrencyProvider");
  }
  if (!hydrated) return { ...context, ...beforeHydration };
  const cookie = getCurrency();
  const currencyCode = cookie === "DEFAULT" ? "USD" : cookie;
  return {
    ...context,
    currencyCode,
    currencySymbol: CURRENCY_SYMBOLS[currencyCode] ?? `${currencyCode} `,
  };
};
