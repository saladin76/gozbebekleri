import { SYSTEM_LOGO_PATH, SYSTEM_BRAND_NAME } from "@/lib/ported-systems/brand";
import type { CSSProperties } from "react";
import { DOC, logoRibbon } from "./sheet-style";
import Medallion from "./Medallion";
import type { ThanksCopy } from "@/lib/certificates/copy-defaults";

/**
 * The thank-you certificate.
 *
 * The same component is the live preview on the success page, the standalone
 * print page, and the sheet the server turns into the PDF, so it takes no
 * hooks: every string arrives as a prop, resolved by the caller from the i18n
 * bundle and the dashboard's overrides (`lib/certificates/copy.ts`). It scales
 * from its own width via container query units, so one set of sizes serves
 * the 1060px sheet, a scaled preview and the A4 print.
 *
 * The two verses are always the Arabic text (`quran` namespace,
 * RELIGIOUS_LOCKED). Outside an Arabic edition the meaning follows beneath in
 * the reader's language.
 *
 * ## What this is, and what it replaced
 *
 * The donor's NAME is the subject of a certificate; "شكر وتقدير" is only what
 * kind of certificate it is. The ported sheet had that the other way round —
 * the title set at 60px in wine, the name smaller beneath a label — and the
 * composition then sat in two clumps with an empty band between them, because
 * the title had spent the weight the middle of the sheet needed.
 *
 * So: the title is an eyebrow, letterspaced and small; the name carries the
 * sheet; the verse above it is set as a framed block rather than a line of
 * running text; and the foot of the sheet is a real register — the seal, the
 * association's name, the serial and the signing line — which is both what
 * makes a certificate read as issued and what fills the band that was empty.
 */

export interface CertificateVerse {
  arabic: string;
  /** Translation of the meaning; null in an Arabic edition. */
  translation: string | null;
}

export interface ThanksCertificateProps {
  /** The name engraved on the plaque. Empty renders a blank line to write on. */
  donorName: string;
  copy: ThanksCopy;
  /** Al-Baqarah 261, at the head of the plaque. */
  verse: CertificateVerse;
  /** Al-Baqarah 110, the closing supplication. */
  duaVerse: CertificateVerse;
  /** `rtl` for Arabic and Urdu editions, `ltr` otherwise. */
  dir: "rtl" | "ltr";
  /** Origin to prefix asset paths with when the sheet renders outside the site. */
  assetBase?: string;
  issuedDate?: string;
  serial?: string;
  /**
   * The sheet's proportions. The landscape sheet is the one issued to donors
   * and e-mailed; the portrait is offered inside the dashboard for an admin
   * who wants a tall frame. Same design, same wording, same code — the two
   * used to be separate files and had already drifted apart.
   */
  aspect?: "landscape" | "portrait";
}

const SERIF = "var(--font-amiri), Amiri, serif";
const SANS = "var(--font-cairo), Cairo, system-ui, sans-serif";

/**
 * Verses, names and titles WRAP.
 *
 * Every one of these lines used to carry `white-space: nowrap` on a sheet with
 * `overflow: hidden`. In Arabic the verses happen to fit, so nothing showed;
 * a translated title, a long donor name or an overridden line was simply cut
 * off the edge of the certificate with nothing to say so. Wrapping is the only
 * behaviour that cannot silently lose text.
 */
const WRAPS: CSSProperties = { whiteSpace: "normal", overflowWrap: "anywhere" };

export default function ThanksCertificate({ donorName, copy, verse, duaVerse, dir, assetBase = "", issuedDate, serial, aspect = "landscape" }: ThanksCertificateProps) {
  const tall = aspect === "portrait";
  return (
    <div
      className={tall ? "cert-sheet cert-sheet-portrait" : "cert-sheet"}
      dir={dir}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: tall ? 760 : 1060,
        margin: "0 auto",
        aspectRatio: tall ? "1/1.414" : "1.414/1",
        containerType: "inline-size",
        background: DOC.paper,
        boxShadow: "0 26px 70px rgba(16,33,43,.18)",
        overflow: "hidden",
        fontFamily: SANS, lineHeight: 1.5, colorScheme: "light",
        color: DOC.ink,
        display: "flex", flexDirection: "column",
      }}
    >
      {/* The six logo squares, edge to edge. */}
      <div aria-hidden="true" style={{ ...logoRibbon(9), flexShrink: 0 }} />

      <div className="cert-frame" style={{ position: "relative", flex: 1, margin: "2.4cqw", border: `1px solid ${DOC.line}`, display: "flex", minHeight: 0 }}>
        {/* A second hairline inside the first: the margin reads as drawn rather
            than as whatever space was left over. */}
        <div aria-hidden="true" style={{ position: "absolute", inset: "0.9cqw", border: `1px solid ${DOC.lineSoft}`, pointerEvents: "none" }} />

        <div
          className="cert-body"
          style={{
            position: "relative", flex: 1, minHeight: 0,
            padding: tall ? "4cqw 6cqw 3.4cqw" : "2.6cqw 6cqw 2.2cqw",
            display: "grid", gridTemplateRows: "auto minmax(0,1fr) auto",
            justifyItems: "center", textAlign: "center", boxSizing: "border-box",
          }}
        >
          {/* ── Head: the issuer ─────────────────────────────────────────── */}
          <div style={{ display: "grid", justifyItems: "center", gap: "0.5cqw", width: "100%" }}>
            {/* The logo keeps its own colours on transparent ground: no plate
                behind it, no glow. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- sized as a share of the sheet, not in pixels */}
            <img src={assetBase + SYSTEM_LOGO_PATH} alt={SYSTEM_BRAND_NAME} style={{ width: tall ? "26cqw" : "16cqw", maxWidth: 190, height: "auto" }} />
            <span dir="rtl" style={{ fontFamily: SERIF, fontSize: "clamp(10px,1.35cqw,18px)", color: DOC.muted, letterSpacing: ".02em" }}>
              بسم الله الرحمن الرحيم
            </span>
          </div>

          {/* ── The verse and the subject: one centred group ─────────────── */}
          <div style={{ display: "grid", alignContent: "center", justifyItems: "center", gap: "1.6cqw", width: "100%" }}>
          <div style={{ display: "grid", justifyItems: "center", gap: "0.55cqw", width: "100%" }}>
            <Rule />
            <p dir="rtl" style={{ margin: 0, width: "96%", fontFamily: SERIF, fontSize: "clamp(12px,1.72cqw,24px)", fontWeight: 700, lineHeight: 2, color: DOC.blueDeep, ...WRAPS }}>
              {verse.arabic}
            </p>
            {verse.translation ? (
              <p style={{ margin: 0, width: "88%", fontSize: "clamp(8px,0.95cqw,13px)", lineHeight: 1.7, color: DOC.muted, ...WRAPS }}>{verse.translation}</p>
            ) : null}
            <Rule />
          </div>

          <div style={{ display: "grid", justifyItems: "center", gap: "0.6cqw", width: "100%" }}>
            <span style={{ fontFamily: SERIF, fontSize: "clamp(13px,1.9cqw,27px)", fontWeight: 700, color: DOC.blue, lineHeight: 1.4, ...WRAPS }}>
              {copy.title}
            </span>
            <span style={{ fontSize: "clamp(9px,1.12cqw,15px)", color: DOC.muted, ...WRAPS }}>{copy.nameLabel}</span>

            {/* The name line keeps its height when empty, so a certificate
                printed before the donor typed a name has a rule to write on. */}
            <span
              style={{
                display: "grid", placeItems: "center", width: "86%", minHeight: "4.6cqw",
                padding: "0 0 0.5cqw", borderBottom: `1.5px solid ${DOC.line}`,
                fontFamily: SERIF,
                fontSize: donorName.length > 42 ? "clamp(15px,2.3cqw,32px)" : "clamp(20px,3.5cqw,49px)",
                fontWeight: 700, lineHeight: 1.35, color: DOC.ink, overflowWrap: "anywhere",
              }}
            >
              {donorName}
            </span>

            {copy.body.trim() ? (
              <p style={{ margin: "0.2cqw 0 0", width: "88%", fontSize: copy.body.length > 700 ? "clamp(9px,0.98cqw,13px)" : "clamp(10px,1.22cqw,16px)", lineHeight: 1.8, color: DOC.ink, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{copy.body}</p>
            ) : null}

            <p dir="rtl" style={{ margin: "0.6cqw 0 0", width: "96%", fontFamily: SERIF, fontSize: "clamp(12px,1.62cqw,23px)", fontWeight: 700, lineHeight: 1.9, color: DOC.blueDeep, ...WRAPS }}>
              {duaVerse.arabic}
            </p>
            {duaVerse.translation ? (
              <p style={{ margin: 0, width: "88%", fontSize: "clamp(8px,0.95cqw,13px)", lineHeight: 1.7, color: DOC.muted, ...WRAPS }}>{duaVerse.translation}</p>
            ) : null}
            {copy.duaText.trim() ? (
              <p style={{ margin: 0, width: "88%", fontSize: "clamp(9px,1.1cqw,15px)", lineHeight: 1.8, color: DOC.muted, ...WRAPS }}>{copy.duaText}</p>
            ) : null}
          </div>
          </div>

          {/* ── The register: seal, issuer, serial, signature ─────────────── */}
          <div
            className="cert-foot"
            style={{
              display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "end",
              gap: "2cqw", width: "100%", paddingTop: "1.6cqw",
            }}
          >
            <div style={{ display: "grid", gap: "0.35cqw", justifyItems: "center" }}>
              <span style={{ width: "100%", maxWidth: 230, borderBottom: `1px solid ${DOC.line}` }} />
              <span style={{ fontSize: "clamp(8px,0.95cqw,12px)", fontWeight: 700, color: DOC.muted, ...WRAPS }}>{copy.orgName}</span>
            </div>

            <div style={{ display: "grid", justifyItems: "center", gap: "0.3cqw" }}>
              <Medallion size={tall ? 74 : 92} />
              {copy.motto.trim() ? (
                <span style={{ fontFamily: SERIF, fontSize: "clamp(9px,1.1cqw,15px)", fontWeight: 700, color: DOC.blue, ...WRAPS }}>{copy.motto}</span>
              ) : null}
            </div>

            <div style={{ display: "grid", gap: "0.35cqw", justifyItems: "center" }}>
              <span style={{ width: "100%", maxWidth: 230, borderBottom: `1px solid ${DOC.line}` }} />
              {issuedDate ? (
                <span style={{ fontSize: "clamp(8px,0.95cqw,12px)", color: DOC.muted }}>
                  <bdi>{serial}</bdi> · {issuedDate}
                </span>
              ) : (
                <span style={{ fontSize: "clamp(8px,0.95cqw,12px)", color: DOC.muted }}>&nbsp;</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div aria-hidden="true" style={{ ...logoRibbon(5), flexShrink: 0 }} />
    </div>
  );
}

/** The hairline that brackets the opening verse. */
function Rule() {
  return <span aria-hidden="true" style={{ width: "38%", height: 1, background: DOC.line }} />;
}
