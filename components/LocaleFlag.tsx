"use client";

import ReactCountryFlag from "react-country-flag";

/**
 * A flag for one of the site's own locales, served from this site.
 *
 * react-country-flag's `svg` mode points at cdn.jsdelivr.net by default. Those two flags were the
 * FIRST images in the document on every page — before any campaign photo — so each cold visit paid
 * a DNS lookup, a TLS handshake and a round trip to a third party before the page could finish.
 * Half the site's visitors arrive inside the Facebook or Instagram in-app browser on a phone,
 * where that handshake is at its most expensive.
 *
 * The eight locale flags are 6.7 KB in total, so they live in /public/flags and come down the
 * connection that is already open.
 *
 * Only for the site's own locales: /public/flags holds those eight and nothing else. A picker over
 * arbitrary countries (the profile page) still needs the CDN.
 */
export function LocaleFlag({
  countryCode,
  alt,
  style,
}: {
  countryCode: string;
  alt?: string;
  style?: React.CSSProperties;
}) {
  return (
    <ReactCountryFlag
      svg
      cdnUrl="/flags/"
      cdnSuffix="svg"
      countryCode={countryCode}
      alt={alt}
      style={style}
    />
  );
}
