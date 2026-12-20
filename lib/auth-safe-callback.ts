import { SITE_URL } from "@/lib/seo";

/**
 * Only a same-origin local path may be used as a post-authentication redirect.
 *
 * `callbackUrl` arrives from the query string on the auth error and
 * profile-completion pages, where it was passed straight to `signIn()` and
 * `router.replace()`. An absolute URL there carries the user off-site right
 * after they authenticate, which is the classic phishing hand-off.
 *
 * `startsWith("/")` is not sufficient: `//evil.tld` is protocol-relative and
 * navigates away. Parsing against our own origin and then comparing origins is
 * what actually settles it.
 *
 * `/api` and `/auth` are refused so a callback cannot bounce back into the
 * auth machinery and loop.
 *
 * Ported from the sibling repo (saladin76/minberiaksa), with the hard-coded
 * origin replaced by this site's own SITE_URL.
 */
export function safeAuthCallback(raw: unknown, locale = "ar"): string {
  const fallback = `/${locale}`;
  if (
    typeof raw !== "string" ||
    !raw ||
    raw === "undefined" ||
    /[\\\u0000-\u001f\u007f]/.test(raw) ||
    !(raw.startsWith("/") || raw.startsWith("https://"))
  ) {
    return fallback;
  }
  try {
    const url = new URL(raw, SITE_URL);
    let path = url.pathname;
    // Double-decode: a single decode still leaves %252e%252e style payloads.
    for (let i = 0; i < 2; i++) path = decodeURIComponent(path);
    if (
      url.origin !== new URL(SITE_URL).origin ||
      url.username ||
      url.password ||
      /[\\\u0000-\u001f\u007f]/.test(path) ||
      /(?:^|\/)(?:api|auth)(?:\/|$)/i.test(path) ||
      path.startsWith("//")
    ) {
      return fallback;
    }
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
