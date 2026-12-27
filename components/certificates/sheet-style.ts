import type { CSSProperties } from "react";

/**
 * The association's own document palette.
 *
 * What was here before came with the ported templates and was the other
 * institution's: wine #7C2318, gold #D39A27, navy #132C38, on a woven cream
 * ground with gold corner brackets. Those documents went out under our name
 * wearing someone else's identity.
 *
 * The replacement is taken from the logo itself rather than invented. The
 * logo is a ring of six coloured squares around a deep blue wordmark, so the
 * documents are built from that blue, and the six squares return as one thin
 * ribbon: the signature mark of our documents, and nothing like a gold plaque.
 *
 * Paper is white, not cream. The association prints these, and a tinted
 * ground costs a full-bleed ink pass on every sheet while reading worse in
 * black and white.
 */

/** Sampled from public/logo.png: the wordmark's blue and its six squares. */
export const LOGO_BLUE = "#0060A6";
export const LOGO_SQUARES = ["#1F9246", "#F16322", "#2989C9", "#452362", "#B51F2E", "#B81F68"] as const;

/** The site's own blue (#025EB8 across the site) and its accent red. */
export const SITE_BLUE = "#025EB8";
export const SITE_RED = "#C0392B";

export const DOC = {
  ink: "#10212B",
  blue: SITE_BLUE,
  blueDeep: LOGO_BLUE,
  muted: "#5A6872",
  line: "#D7DEE5",
  lineStrong: "#A9BACB",
  lineSoft: "#EAEFF4",
  paper: "#FFFFFF",
  wash: "#F4F8FC",
  paid: "#1F7A4D",
} as const;

/**
 * The six logo squares as one ribbon.
 *
 * A gradient with hard stops rather than six elements, so the PDF renderer
 * composites one painted box instead of six, and so the ribbon cannot break
 * apart at a page edge.
 */
export function logoRibbon(height = 6): CSSProperties {
  const step = 100 / LOGO_SQUARES.length;
  const stops = LOGO_SQUARES.map((colour, index) => `${colour} ${index * step}% ${(index + 1) * step}%`).join(", ");
  return { height, width: "100%", background: `linear-gradient(90deg, ${stops})`, flexShrink: 0 };
}

/**
 * The certificate's ground: plain white.
 *
 * Kept as an exported style rather than inlined so the sheets, the on-screen
 * preview and the PDF cannot drift apart, and so a future tint is one edit.
 */
export const CERTIFICATE_GROUND: CSSProperties = {
  position: "absolute",
  inset: 0,
  pointerEvents: "none",
  backgroundColor: DOC.paper,
};
