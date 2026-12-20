/**
 * Public-site design tokens (website redesign, Dec 2026).
 *
 * One source of truth for the redesigned public pages: home, about, projects,
 * project, zakat, packages. The values come from the approved design canvas
 * ("تصور مرئي — موقع جمعية قرة العيون") and evolve the live zakat page rather
 * than replace it. Tailwind reads them (tailwind.config.ts → `site-*`), and
 * components that need a raw value (SVG fills, inline styles) import them here.
 *
 * Rules the design settled on:
 * - One typeface for the whole public site: Readex Pro (Amiri only for verses).
 * - One weight for emphasis: 600. Body text 400.
 * - Orange is for actions only (buttons, the selected share). Keyword colouring
 *   inside headings is limited to the zakat / Ramadan / hero key word.
 * - Navy for headings, brand blue for links, prices and selected states.
 * - No eyebrow captions above headings.
 */

export const siteColors = {
  /** Headings and body ink. */
  ink: "#1F2842",
  /** Secondary text. */
  muted: "#5B6475",
  /** Long-form paragraph text. */
  body: "#3A4254",
  /** Brand blue: links, prices, selected states, secondary buttons. */
  blue: "#065EA4",
  blueDark: "#07438C",
  /** Light blue ground for panels and selected chips. */
  tint: "#EEF4FB",
  panel: "#F2F6FB",
  /** Off-white section ground. */
  ground: "#F9F9F9",
  /** Hairlines and card outlines. */
  line: "#E6ECF3",
  lineStrong: "#D9DEE6",
  /**
   * Action orange. Darker than the logo orange (#FA5D17) so white button text
   * passes WCAG AA 4.5:1 (#C04E0C = 4.84:1; the canvas's #C9520D is 4.47:1 and
   * the live zakat CTA #D9520C is 4.07:1 — both just fail, hence this shade).
   * Use `orangeBright` only for words on navy/photo grounds.
   */
  action: "#C04E0C",
  actionHover: "#A8430A",
  orangeBright: "#FF7A3D",
  /** Share / progress fill. */
  progress: "#F07A2E",
  /** Footer grounds. */
  footer: "#0A2D6E",
  footerDeep: "#071D4A",
  /** Hero overlay base (navy over photos). */
  overlay: "#081E40",
} as const;

export const siteRadii = {
  /** Buttons, inputs, chips. */
  btn: "10px",
  /** Badges on photos. */
  badge: "8px",
  /** Cards. */
  card: "14px",
  /** Large panels and widgets. */
  panel: "20px",
} as const;

export const siteShadows = {
  /** Cards: hairline outline, almost no lift. */
  card: "0 1px 3px rgba(15,40,80,.05), 0 0 0 1px #E6ECF3",
  /** Donation widgets floating over a hero. */
  float: "0 12px 32px rgba(15,40,80,.08)",
  /** Widget over a dark photo hero. */
  floatDark: "0 24px 60px rgba(0,10,30,.35)",
} as const;

/** [size, { lineHeight, fontWeight }] — Tailwind fontSize tuples. */
type FontSizeTuple = [string, { lineHeight: string; fontWeight: string }];
export const siteType: Record<string, FontSizeTuple> = {
  "site-display": ["60px", { lineHeight: "1.25", fontWeight: "600" }],
  "site-h1": ["46px", { lineHeight: "1.35", fontWeight: "600" }],
  "site-h2": ["32px", { lineHeight: "1.35", fontWeight: "600" }],
  "site-h3": ["24px", { lineHeight: "1.4", fontWeight: "600" }],
  "site-h4": ["18px", { lineHeight: "1.5", fontWeight: "600" }],
  "site-lead": ["20px", { lineHeight: "1.8", fontWeight: "400" }],
  "site-body": ["16px", { lineHeight: "1.9", fontWeight: "400" }],
};

/** Vertical rhythm between page sections. */
export const siteSpacing = {
  section: "96px",
  sectionMobile: "56px",
  container: "1240px",
} as const;
