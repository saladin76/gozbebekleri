/**
 * The Hijri date beside the Gregorian one.
 *
 * A thank-you certificate from an Islamic relief association is kept, framed
 * and shown; the Hijri date is how its reader places it in the year, and a
 * document that carries only the Gregorian one reads as an office printout.
 *
 * Um al-Qura, which is the calendar Turkey's Diyanet and most of the region
 * publish against. Latin digits, like `documentDate`: a right-to-left
 * formatter inserts direction marks between the parts, and those reorder
 * digits even inside an isolated cell of a PDF.
 *
 * Returns an empty string when the runtime's ICU has no Islamic calendar,
 * which the sheet renders as no second line rather than as a broken one.
 */
export function hijriDate(date: Date, locale: string): string {
  try {
    const formatted = new Intl.DateTimeFormat(`${locale}-u-ca-islamic-umalqura-nu-latn`, {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/Istanbul",
    }).format(date);
    const clean = formatted.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim();
    // A runtime without the calendar silently falls back to the Gregorian one,
    // which would print the same year twice under two different labels.
    return /\d{4}/.test(clean) && !clean.includes(String(date.getUTCFullYear())) ? clean : "";
  } catch {
    return "";
  }
}
