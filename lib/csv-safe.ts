/**
 * Spreadsheet-safe CSV cells.
 *
 * A text cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return is
 * run as a formula by Excel and Google Sheets. So a campaign name, an internal
 * note or a donor-supplied string such as `=HYPERLINK("http://…","Click")` — or
 * worse, something that calls out to a URL with the sheet's contents — stops
 * being data and becomes an attack on whoever in the association opens the
 * export. Quoting does not prevent it: Excel strips the quotes and runs what is
 * inside.
 *
 * Such cells get a leading apostrophe, which Excel and Sheets both read as
 * "this is text". Real numbers, and strings that are plain numbers (`-12.5`),
 * are left alone so numeric columns stay numeric and still add up.
 *
 * Ported from the minberiaksa repository, where the same exports exist.
 */
const PLAIN_NUMBER = /^-?\d+(?:\.\d+)?$/;

export function neutraliseFormula(text: string): string {
  if (!/^[=+\-@\t\r]/.test(text) || PLAIN_NUMBER.test(text)) return text;
  return `'${text}`;
}

/** One always-quoted cell, which is what the dashboard's exports used. */
export function csvCell(value: unknown): string {
  const text = value == null ? "" : typeof value === "number" ? String(value) : neutraliseFormula(String(value));
  return `"${text.replace(/"/g, '""')}"`;
}

/** One cell quoted only when it needs to be (commas, quotes, line breaks). */
export function csvCellMinimal(value: unknown): string {
  const text = value == null ? "" : typeof value === "number" ? String(value) : neutraliseFormula(String(value));
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
