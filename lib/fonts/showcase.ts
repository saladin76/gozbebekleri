import localFont from "next/font/local";

/**
 * The public site's typefaces: the pair the association already designs with.
 *
 * Tajawal for Arabic and Plus Jakarta Sans for Latin — a geometric Arabic sans
 * and its Latin counterpart, chosen so the two scripts read as one family. The
 * site had been on Readex Pro since the design-system work, then briefly back
 * on Noto Kufi Arabic, which is a Kufi display face: its sharp angular
 * terminals are the point of the design and are not what the association wants
 * for body copy.
 *
 * Tajawal here is the Arabic subset only — no Latin letters and no digits. That
 * is deliberate: a browser picks a font per character, so every Latin word and
 * every price in an Arabic page falls through to Plus Jakarta Sans on its own,
 * which is exactly the pairing the association's designs use. Giving Tajawal
 * its Latin glyphs would quietly undo that.
 *
 * Plus Jakarta Sans comes in two faces for the same reason: the `latin` subset
 * has no ğ ş İ ı, so Turkish pages fall through to the `latin-ext` face for
 * those letters alone. Same typeface, so the join is invisible.
 *
 * Amiri stays for Quran verses and hadith, and for nothing else.
 *
 * All four are self-hosted rather than loaded through `next/font/google`: that
 * loader downloads the font from Google's servers at build time, so one network
 * hiccup fails the whole production deploy — it did, on 2026-12-26. See
 * app/fonts/README for sources and checksums.
 */
export const tajawal = localFont({
  src: [
    { path: "../../app/fonts/Tajawal-400.woff2", weight: "400", style: "normal" },
    { path: "../../app/fonts/Tajawal-500.woff2", weight: "500", style: "normal" },
    { path: "../../app/fonts/Tajawal-700.woff2", weight: "700", style: "normal" },
    { path: "../../app/fonts/Tajawal-800.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-tajawal",
  display: "swap",
});

export const plusJakartaSans = localFont({
  src: [
    { path: "../../app/fonts/PlusJakartaSans-400.woff2", weight: "400", style: "normal" },
    { path: "../../app/fonts/PlusJakartaSans-500.woff2", weight: "500", style: "normal" },
    { path: "../../app/fonts/PlusJakartaSans-600.woff2", weight: "600", style: "normal" },
    { path: "../../app/fonts/PlusJakartaSans-700.woff2", weight: "700", style: "normal" },
    { path: "../../app/fonts/PlusJakartaSans-800.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-jakarta",
  display: "swap",
});

/**
 * Turkish letters only. Not preloaded: seven of the eight locales never touch
 * it, and the Arabic site would be paying for five files it never draws from.
 */
export const plusJakartaSansExt = localFont({
  src: [
    { path: "../../app/fonts/PlusJakartaSans-ext-400.woff2", weight: "400", style: "normal" },
    { path: "../../app/fonts/PlusJakartaSans-ext-500.woff2", weight: "500", style: "normal" },
    { path: "../../app/fonts/PlusJakartaSans-ext-600.woff2", weight: "600", style: "normal" },
    { path: "../../app/fonts/PlusJakartaSans-ext-700.woff2", weight: "700", style: "normal" },
    { path: "../../app/fonts/PlusJakartaSans-ext-800.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-jakarta-ext",
  display: "swap",
  preload: false,
});

export const amiri = localFont({
  src: [{ path: "../../app/fonts/Amiri-Regular.woff2", weight: "400", style: "normal" }],
  variable: "--font-verse",
  display: "swap",
});

export const showcaseFontVars = `${tajawal.variable} ${plusJakartaSans.variable} ${plusJakartaSansExt.variable} ${amiri.variable}`;
