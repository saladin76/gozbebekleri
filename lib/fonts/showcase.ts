import localFont from "next/font/local";

/**
 * Brand guidelines v2: Readex Pro for Arabic and Turkish, Amiri only for Quran verses and hadith.
 * Scoped to the zakat and impact pages through CSS variables.
 *
 * Self-hosted, not `next/font/google`: that loader downloads the font from Google's servers at
 * build time, so one network hiccup fails the whole production deploy — it did, on 2026-12-26,
 * with `module-not-found` on the generated readex_pro module CSS. Poppins and Noto Kufi Arabic
 * were moved off the Google loader earlier for the same reason; these two were added later and
 * were the last ones still fetched over the network. The files sit beside them in app/fonts —
 * see that folder's README for sources and checksums.
 */
export const readexPro = localFont({
  // One variable file, wght 160–700; the site uses 300–700. Its second axis (HEXP) stays at its
  // default of 0, which is the shape Google served for these weights.
  src: [{ path: "../../app/fonts/ReadexPro-Variable.woff2", weight: "300 700", style: "normal" }],
  variable: "--font-brand",
  display: "swap",
});

export const amiri = localFont({
  src: [{ path: "../../app/fonts/Amiri-Regular.woff2", weight: "400", style: "normal" }],
  variable: "--font-verse",
  display: "swap",
});

export const showcaseFontVars = `${readexPro.variable} ${amiri.variable}`;
