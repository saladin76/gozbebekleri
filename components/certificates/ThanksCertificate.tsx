import { SYSTEM_LOGO_PATH, SYSTEM_BRAND_NAME } from "@/lib/ported-systems/brand";
import type { CSSProperties } from "react";
import type { ThanksCopy } from "@/lib/certificates/copy-defaults";

/**
 * The thank-you certificate, built to the design the association supplied.
 *
 * The same component is the live preview on the success page, the standalone
 * print page, and the sheet the server turns into the PDF, so it takes no
 * hooks: every string arrives as a prop, resolved by the caller from the i18n
 * bundle and the dashboard's overrides (`lib/certificates/copy.ts`).
 *
 * ## Fixed pixels became container units
 *
 * The supplied design is 1123 × 794 — A4 landscape at 96dpi — and sizes
 * everything in pixels. Those are kept as proportions of the sheet's own width
 * (`cqw`, where 1cqw = 11.23px of the original) rather than as pixels, because
 * the same component renders at three sizes: the full sheet, a scaled preview
 * inside the success page, and the printed page, whose width in CSS pixels is
 * not 1123. In pixels the frame, the type and the rules would each drift at a
 * different rate and the sheet would stop being the design.
 *
 * ## Arabic and letter-spacing
 *
 * The design letterspaces the kicker by 3px. Arabic letters join, and spacing
 * them pulls the joins apart — the word reads as separate glyphs. The kicker
 * is therefore spaced only in editions whose script does not join; the Arabic
 * is carried by weight and colour instead.
 */

export interface CertificateVerse {
  arabic: string;
  /** "سورة البقرة: ٢٧٣" — the citation under the verse. */
  label?: string;
  /** Translation of the meaning; null in an Arabic edition. */
  translation: string | null;
}

export interface ThanksCertificateProps {
  /** The name on the sheet. Empty renders a blank line to write on. */
  donorName: string;
  copy: ThanksCopy;
  /** Al-Baqarah 273, beneath the body. */
  verse: CertificateVerse;
  /** `rtl` for Arabic and Urdu editions, `ltr` otherwise. */
  dir: "rtl" | "ltr";
  /** Origin to prefix asset paths with when the sheet renders outside the site. */
  assetBase?: string;
  /** The sheet's proportions; the dashboard offers a portrait alternate. */
  aspect?: "landscape" | "portrait";
}

const SERIF = "var(--font-amiri), Amiri, serif";
const SANS = "var(--font-tajawal), Tajawal, Poppins, sans-serif";

const PAPER = "#fffdf9";
const GOLD = "#C9A227";
const GOLD_SOFT = "#e0d2a8";
const INK = "#0c1a33";
const BLUE = "#1B5FB0";

/** 1cqw of the design's own 1123px width. */
const u = (px: number) => `${(px / 1123) * 100}cqw`;

/**
 * The ground: an eight-point star and a turned square, tiled.
 *
 * One opaque tile as a data URI rather than a stack of elements — the PDF
 * renderer composites overlapping translucent layers unpredictably, and a
 * watermark that prints differently from the preview is worse than none.
 */
const TILE =
  "<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'>" +
  "<g fill='none' stroke='%230c1a33' stroke-width='1.1'>" +
  "<path d='M32 6 L41 23 L58 32 L41 41 L32 58 L23 41 L6 32 L23 23 Z'/>" +
  "<rect x='18' y='18' width='28' height='28' transform='rotate(45 32 32)'/>" +
  "</g></svg>";

/** Nothing on this sheet is pinned to one line: a long name must wrap, not vanish. */
const WRAPS: CSSProperties = { whiteSpace: "normal", overflowWrap: "anywhere" };

/** A corner: two gold rules and a turned square with the paper showing through. */
function Corner({ v, h }: { v: "top" | "bottom"; h: "left" | "right" }) {
  const rule: CSSProperties = { position: "absolute", background: GOLD, [v]: 0, [h]: 0 };
  return (
    <span aria-hidden="true" style={{ position: "absolute", width: u(46), height: u(46), [v]: u(30), [h]: u(30) } as CSSProperties}>
      <span style={{ ...rule, width: u(46), height: 1 }} />
      <span style={{ ...rule, width: 1, height: u(46) }} />
      <span
        style={{
          position: "absolute", width: u(13), height: u(13), background: GOLD,
          transform: "rotate(45deg)", [v]: u(-7), [h]: u(-7),
        } as CSSProperties}
      >
        <span style={{ position: "absolute", inset: u(4), background: PAPER }} />
      </span>
    </span>
  );
}

/** The gold lozenge the design sets on its rules. */
function Lozenge({ style }: { style?: CSSProperties }) {
  return (
    <span aria-hidden="true" style={{ position: "absolute", width: u(8), height: u(8), background: GOLD, transform: "rotate(45deg)", ...style }} />
  );
}

export default function ThanksCertificate({ donorName, copy, verse, dir, assetBase = "", aspect = "landscape" }: ThanksCertificateProps) {
  const tall = aspect === "portrait";
  const joins = dir === "rtl"; // Arabic and Urdu join; a spaced kicker breaks them

  /**
   * The design's type scale assumes a body of two lines. The association's
   * wording runs to four, and the sheet is a fixed page with `overflow:
   * hidden` — so the extra lines pushed the signature past the frame and the
   * association's own name was cut off the bottom edge. The body and the
   * space around it tighten rather than the page losing a line in silence.
   */
  const long = copy.body.trim().length > 240;

  return (
    <div
      className={tall ? "cert-sheet cert-sheet-portrait" : "cert-sheet"}
      dir={dir}
      style={{
        position: "relative", width: "100%", maxWidth: tall ? 794 : 1123, margin: "0 auto",
        aspectRatio: tall ? "794/1123" : "1123/794",
        containerType: "inline-size",
        background: PAPER,
        boxShadow: "0 26px 70px rgba(12,26,51,.18)",
        overflow: "hidden", colorScheme: "light",
        fontFamily: SANS, color: INK, lineHeight: 1.5,
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: "absolute", inset: u(42), pointerEvents: "none", opacity: 0.045,
          backgroundImage: `url("data:image/svg+xml;utf8,${TILE}")`,
          backgroundSize: `${u(64)} ${u(64)}`,
        }}
      />

      <div aria-hidden="true" style={{ position: "absolute", inset: u(22), border: `1px solid ${GOLD}` }} />
      <div aria-hidden="true" style={{ position: "absolute", inset: u(30), border: `${u(3)} solid ${GOLD}` }} />
      <div aria-hidden="true" style={{ position: "absolute", inset: u(41), border: `1px solid ${GOLD_SOFT}` }} />
      <Corner v="top" h="right" />
      <Corner v="top" h="left" />
      <Corner v="bottom" h="right" />
      <Corner v="bottom" h="left" />

      <div
        className="cert-body"
        style={{
          position: "absolute", top: u(tall ? 92 : 76), insetInline: u(tall ? 76 : 100), bottom: u(tall ? 88 : 74),
          display: "flex", flexDirection: "column", textAlign: "center",
        }}
      >
        {/* The logo keeps its own colours on the paper: no plate, no glow. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- sized as a share of the sheet, not in pixels */}
        <img
          src={assetBase + SYSTEM_LOGO_PATH}
          alt={SYSTEM_BRAND_NAME}
          style={{ width: u(tall ? 260 : 196), height: "auto", display: "block", margin: `0 auto ${u(18)}` }}
        />

        {copy.title.trim() ? (
          <div style={{ fontSize: u(13), fontWeight: 700, lineHeight: 1, color: "#a08a4a", letterSpacing: joins ? undefined : u(3), ...WRAPS }}>
            {copy.title}
          </div>
        ) : null}
        <span aria-hidden="true" style={{ width: u(54), height: u(2), background: GOLD, margin: `${u(16)} auto 0` }} />

        {copy.headline.trim() ? (
          <h1 style={{ margin: `${u(18)} 0 0`, fontFamily: SERIF, fontSize: u(46), fontWeight: 700, lineHeight: 1.25, color: INK, ...WRAPS }}>
            {copy.headline}
          </h1>
        ) : null}

        {copy.nameLabel.trim() ? (
          <div style={{ marginTop: u(22), fontSize: u(18), fontWeight: 500, lineHeight: 1.9, color: "#5c6676", ...WRAPS }}>{copy.nameLabel}</div>
        ) : null}

        {/* The name line keeps its height when empty, so a certificate printed
            before the donor typed a name has a rule to write on. */}
        <div
          style={{
            marginTop: u(8), fontFamily: SERIF, fontWeight: 700, lineHeight: 1.4, color: BLUE,
            fontSize: donorName.length > 38 ? u(26) : u(40), minHeight: u(58), padding: `0 ${u(20)}`,
            overflowWrap: "anywhere",
          }}
        >
          {donorName}
        </div>
        <div style={{ position: "relative", width: u(420), maxWidth: "100%", height: 1, background: "#ddd3bc", margin: `${u(6)} auto 0` }}>
          <Lozenge style={{ top: u(-4), insetInlineStart: u(-22) }} />
          <Lozenge style={{ top: u(-4), insetInlineEnd: u(-22) }} />
        </div>

        {copy.body.trim() ? (
          <p style={{ margin: `${u(long ? 16 : 26)} 0 0`, padding: `0 ${u(tall ? 20 : long ? 56 : 90)}`, fontSize: u(long ? 14.5 : 17), fontWeight: 400, lineHeight: long ? 1.85 : 2, color: "#3a4254", whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
            {copy.body}
          </p>
        ) : null}

        <div style={{ position: "relative", marginTop: u(long ? 20 : 34), paddingTop: u(long ? 20 : 26) }}>
          <span aria-hidden="true" style={{ position: "absolute", top: 0, insetInlineStart: "50%", transform: "translateX(50%)", width: u(150), height: 1, background: GOLD }} />
          <Lozenge style={{ top: u(-4), insetInlineStart: "50%", transform: "translateX(50%) rotate(45deg)" }} />
          <p dir="rtl" style={{ margin: 0, fontFamily: SERIF, fontSize: u(23), fontWeight: 700, lineHeight: 1.9, color: INK, ...WRAPS }}>
            {verse.arabic}
          </p>
          {verse.label ? (
            <span style={{ display: "block", marginTop: u(14), fontSize: u(13), fontWeight: 500, lineHeight: 1, color: "#9a9484", ...WRAPS }}>{verse.label}</span>
          ) : null}
          {verse.translation ? (
            <p style={{ margin: `${u(10)} auto 0`, width: "88%", fontSize: u(13), lineHeight: 1.7, color: "#9a9484", ...WRAPS }}>{verse.translation}</p>
          ) : null}
        </div>

        <span style={{ flex: "1 1 auto", minHeight: 0 }} />

        <div style={{ flex: "0 0 auto", display: "grid", justifyItems: "center" }}>
          <span aria-hidden="true" style={{ width: u(230), maxWidth: "100%", height: 1, background: "#c9cedb", marginBottom: u(9) }} />
          {copy.signatoryName.trim() ? (
            <span style={{ fontSize: u(14), fontWeight: 700, lineHeight: 1.6, color: INK, ...WRAPS }}>{copy.signatoryName}</span>
          ) : null}
          {copy.signatureLabel.trim() ? (
            <span style={{ fontSize: u(12.5), fontWeight: 500, lineHeight: 1.6, color: "#5c6676", ...WRAPS }}>{copy.signatureLabel}</span>
          ) : null}
          {copy.orgName.trim() ? (
            <span style={{ fontSize: u(11.5), fontWeight: 400, lineHeight: 1.6, color: "#9099a8", ...WRAPS }}>{copy.orgName}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
