const MAX_LENGTH = 2000;

/** The comment as it may be stored, or null when it is missing, blank or too long. */
export function commentText(body: unknown): string | null {
  const raw = (body as { text?: unknown } | null)?.text;
  const text = typeof raw === "string" ? raw.trim() : "";
  return text && text.length <= MAX_LENGTH ? text : null;
}
