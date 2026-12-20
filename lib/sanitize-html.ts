import DOMPurify from "isomorphic-dompurify";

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
 */
export function sanitizeEditorHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      "p", "br", "hr", "div", "span", "blockquote", "pre", "code",
      "h1", "h2", "h3", "h4", "h5", "h6",
      "ul", "ol", "li",
      "strong", "b", "em", "i", "u", "s", "sub", "sup", "mark", "small",
      "a", "img", "figure", "figcaption",
      "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption",
      "iframe",
    ],
    ALLOWED_ATTR: [
      "href", "target", "rel", "title",
      "src", "alt", "width", "height", "loading",
      "class", "dir", "lang", "colspan", "rowspan", "align",
      "allow", "allowfullscreen", "frameborder",
    ],
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:|\/|#)/i,
    ADD_ATTR: ["target"],
  });
}
