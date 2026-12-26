import localFont from "next/font/local";

/**
 * Amiri for Quran verses and hadith, and nothing else.
 *
 * The public site was moved to Readex Pro with the design-system work; the
 * association asked for its earlier face back, so `font-brand` now resolves to
 * Noto Kufi Arabic with Poppins for Latin — the two faces the site already
 * loads for everything else — and Readex Pro is no longer referenced. Its file
 * stays in app/fonts beside the others, so going back is a one-line change.
 *
 * Self-hosted, not `next/font/google`: that loader downloads the font from Google's servers at
 * build time, so one network hiccup fails the whole production deploy — it did, on 2026-12-26,
 * with `module-not-found` on the generated readex_pro module CSS. Poppins and Noto Kufi Arabic
 * were moved off the Google loader earlier for the same reason. See app/fonts/README for
 * sources and checksums.
 */
export const amiri = localFont({
  src: [{ path: "../../app/fonts/Amiri-Regular.woff2", weight: "400", style: "normal" }],
  variable: "--font-verse",
  display: "swap",
});

export const showcaseFontVars = amiri.variable;
