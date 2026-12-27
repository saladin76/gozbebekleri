/**
 * The placeholders a certificate's body may carry, and what happens when one
 * has no value.
 *
 * The thank-you certificate's Arabic body is written as a sentence about the
 * donation: "لمساهمته في {{project}}، وصلت إلى {{region}}". Both facts are
 * optional in practice — a donation can span several projects, a manually
 * issued certificate may name none, and no project carries a region yet — so
 * the question this module answers is what a sentence should read like when
 * one of its facts is missing.
 *
 * Leaving the token in prints `{{region}}` on the donor's certificate.
 * Replacing it with an empty string prints "وصلت إلى ." Neither is
 * acceptable on a document that goes out under the association's name, so an
 * unfilled token takes its own clause with it, and a sentence left with
 * nothing but punctuation is dropped whole.
 *
 * Pure, so the tests can enumerate it and the dashboard preview can use it.
 */

export const BODY_TOKENS = ["project", "region"] as const;
export type BodyToken = (typeof BODY_TOKENS)[number];
export type BodyTokenValues = Partial<Record<BodyToken, string | null | undefined>>;

/** Arabic and Latin clause separators, kept so they can be re-joined as written. */
const CLAUSE_SPLIT = /([،,؛;.!؟?\n])/;
/** A clause with no letters or digits left in it carries no meaning. */
const HAS_CONTENT = /[\p{L}\p{N}]/u;

const tokenPattern = (name: string) => new RegExp(`\\{\\{\\s*${name}\\s*\\}\\}`, "g");

/** Every `{{token}}` in the text, known or not. */
export function tokensIn(text: string): string[] {
  return [...text.matchAll(/\{\{\s*([a-zA-Z_][\w.]*)\s*\}\}/g)].map((match) => match[1]);
}

/**
 * Fill the tokens a value was given for, and remove the clauses of those that
 * were not — including tokens this module does not know, so a typo in the
 * dashboard cannot reach a donor's certificate as literal braces.
 */
export function fillBodyTokens(text: string, values: BodyTokenValues): string {
  if (!text || !text.includes("{{")) return text.trim();

  let filled = text;
  for (const token of BODY_TOKENS) {
    const value = values[token];
    if (typeof value === "string" && value.trim()) {
      filled = filled.replace(tokenPattern(token), value.trim());
    }
  }

  // Whatever is still a token had no value — including tokens this module does
  // not know, so a typo in the dashboard cannot reach a donor's certificate as
  // literal braces. Work line by line: a line that lost a clause may need its
  // dangling separator closed, and a line that lost nothing must be left alone.
  const lines = filled.split("\n").map((line) => (line.includes("{{") ? dropTokenClauses(line) : tidyLine(line, false)));
  return lines.filter((line) => HAS_CONTENT.test(line)).join("\n").trim();
}

function dropTokenClauses(line: string): string {
  const parts = line.split(CLAUSE_SPLIT);
  const kept: string[] = [];
  for (let index = 0; index < parts.length; index += 2) {
    const clause = parts[index] ?? "";
    const separator = parts[index + 1] ?? "";
    if (clause.includes("{{")) continue; // the clause, and the separator that followed it
    kept.push(clause, separator);
  }
  return tidyLine(kept.join(""), true);
}

/**
 * Clean up what removal left behind: a leading separator, doubled separators,
 * runs of spaces, and — when a clause was actually dropped — a sentence left
 * hanging on a comma, which is closed with a full stop.
 */
function tidyLine(line: string, dropped: boolean): string {
  let out = line
    .replace(/[ \t]+/g, " ")
    .replace(/\s*([،,؛;])\s*/g, "$1 ")
    .replace(/^\s*[،,؛;.!؟?]+\s*/, "")
    .replace(/\s*([،,؛;])\s*(?=[،,؛;.!؟?])/g, "")
    .replace(/\s+([.!؟?])/g, "$1")
    .trim();
  if (dropped && HAS_CONTENT.test(out)) {
    // A line that ended mid-sentence because its last clause went away.
    out = out.replace(/[،,؛;]+$/, ".");
  }
  return out;
}
