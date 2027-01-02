import sanitizeHtml from "sanitize-html";

/**
 * Sanitize editor-authored HTML before it reaches `dangerouslySetInnerHTML`.
 *
 * Legacy blog posts were stored as raw HTML (newer ones are TipTap JSON), so
 * that content still has to be injected rather than rendered as text. Any
 * write path into `Post.content` would otherwise be site-wide script
 * execution, so every such string goes through here first.
 *
 * The allow-list covers what the editor can actually produce: text structure,
 * inline marks, links, images, tables and iframe embeds. Everything else —
 * `<script>`, `<style>`, event handlers, `javascript:` URLs — is dropped.
 *
 * String-based on purpose. DOMPurify needs jsdom on the server, and jsdom does
 * not load in Vercel's runtime (ERR_REQUIRE_ESM), so every article was sent
 * without its content and only appeared after the browser rebuilt the page.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "hr", "div", "span", "blockquote", "pre", "code",
    "h1", "h2", "h3", "h4", "h5", "h6",
    "ul", "ol", "li",
    "strong", "b", "em", "i", "u", "s", "sub", "sup", "mark", "small",
    "a", "img", "figure", "figcaption",
    "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption",
    "iframe",
  ],
  allowedAttributes: {
    "*": [
      "href", "target", "rel", "title",
      "src", "alt", "width", "height", "loading",
      "class", "dir", "lang", "colspan", "rowspan", "align",
      "allow", "allowfullscreen", "frameborder",
    ],
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: { img: ["http", "https", "data"], iframe: ["http", "https"] },
  allowedSchemesAppliedToAttributes: ["href", "src"],
};

export function sanitizeEditorHtml(html: string): string {
  return sanitizeHtml(html, OPTIONS);
}
