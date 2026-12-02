import { Amiri, Readex_Pro } from "next/font/google";

/**
 * Brand guidelines v2: Readex Pro for Arabic and Turkish, Amiri only for Quran verses and hadith.
 * Scoped to the zakat and impact pages through CSS variables.
 */
export const readexPro = Readex_Pro({
  subsets: ["arabic", "latin", "latin-ext"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-brand",
  display: "swap",
});

export const amiri = Amiri({
  subsets: ["arabic"],
  weight: ["400"],
  variable: "--font-verse",
  display: "swap",
});

export const showcaseFontVars = `${readexPro.variable} ${amiri.variable}`;
