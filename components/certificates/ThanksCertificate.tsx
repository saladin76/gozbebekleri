import { SYSTEM_LOGO_PATH, SYSTEM_BRAND_NAME } from "@/lib/ported-systems/brand";
import type { CSSProperties } from "react";
import { CERTIFICATE_GROUND, DOC, logoRibbon } from "./sheet-style";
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
 * Design note: this sheet used to be the other institution's plaque — cream
 * ground, gold rules, gold corner brackets, wine headings. It is now built
 * from our own logo: its blue, and its six squares as the ribbon at the head.
 * See `sheet-style.ts`.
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

export default function ThanksCertificate({ donorName, copy, verse, duaVerse, dir, assetBase = "", issuedDate, serial }: ThanksCertificateProps) {
  return (
    <div
      className="cert-sheet"
      dir={dir}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: 1060,
        margin: "0 auto",
        aspectRatio: "1.414/1",
        containerType: "inline-size",
        background: DOC.paper,
        boxShadow: "0 26px 70px rgba(16,33,43,.18)",
        overflow: "hidden",
        fontFamily: SANS, lineHeight: 1.5, colorScheme: "light",
        color: DOC.ink,
      }}
    >
      <div aria-hidden="true" style={GROUND} />

      {/* The six logo squares across the head of the sheet. */}
      <div aria-hidden="true" style={{ ...logoRibbon(), position: "absolute", insetInline: 0, top: 0 }} />

      {/* One restrained rule, inset from the edge. No corner brackets. */}
      <div aria-hidden="true" style={{ position: "absolute", inset: "3.2%", border: `1.5px solid ${DOC.lineStrong}` }} />

      <div className="cert-body" style={{ position: "relative", height: "100%", padding: "4.4% 8% 4%", display: "grid", gridTemplateRows: "auto auto minmax(0,1fr) auto", textAlign: "center", boxSizing: "border-box" }}>
        <div style={{ display: "grid", justifyItems: "center", gap: 6 }}>
          {/* The logo keeps its own colours on transparent ground: no white
              plate behind it, no glow. eslint-disable-next-line @next/next/no-img-element -- sized as a share of the sheet, not in pixels */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assetBase + SYSTEM_LOGO_PATH} alt={SYSTEM_BRAND_NAME} style={{ width: "22%", maxWidth: 210, height: "auto" }} />
          <span dir="rtl" style={{ marginTop: 6, fontFamily: SERIF, fontSize: "clamp(11px,1.5cqw,20px)", color: DOC.muted, letterSpacing: ".02em" }}>
            بسم الله الرحمن الرحيم
          </span>
          <p dir="rtl" style={{ margin: 0, width: "100%", fontFamily: SERIF, fontSize: "clamp(12px,1.78cqw,25px)", fontWeight: 700, lineHeight: 1.9, color: DOC.blueDeep, ...WRAPS }}>
            {verse.arabic}
          </p>
          {verse.translation ? (
            <p style={{ margin: 0, width: "94%", fontSize: "clamp(9px,1.05cqw,14px)", lineHeight: 1.7, color: DOC.muted }}>{verse.translation}</p>
          ) : null}
        </div>

        <div style={{ display: "grid", justifyItems: "center", gap: 14, padding: "1% 0 0" }}>
          <h1 style={{ margin: 0, fontFamily: SERIF, fontSize: "clamp(30px,4.4cqw,60px)", fontWeight: 700, letterSpacing: ".02em", color: DOC.blue, lineHeight: 1.2, ...WRAPS }}>
            {copy.title}
          </h1>
          <span aria-hidden="true" style={{ width: "14%", minWidth: 70, height: 3, background: DOC.blue, borderRadius: 2 }} />
        </div>

        <div className="cert-main" style={{ display: "grid", alignContent: "center", justifyItems: "center", gap: "0.8cqw" }}>
          <div style={{ display: "grid", justifyItems: "center", gap: 6, width: "100%" }}>
            <span style={{ fontSize: "clamp(11px,1.5cqw,20px)", fontWeight: 700, color: DOC.muted, ...WRAPS }}>{copy.nameLabel}</span>
            {/* The name line keeps its height when empty, so a certificate
                printed before the donor typed a name has a rule to write on. */}
            <span style={{ display: "grid", placeItems: "center", width: "100%", minHeight: 44, padding: "4px 6px", fontSize: donorName.length > 45 ? "clamp(14px,1.8cqw,24px)" : "clamp(18px,2.95cqw,40px)", fontWeight: 800, color: DOC.ink, overflowWrap: "anywhere" }}>
              {donorName}
            </span>
          </div>

          {copy.body.trim() ? (
            <p style={{ margin: 0, width: "94%", fontSize: copy.body.length > 700 ? "clamp(11px,1.05cqw,14px)" : "clamp(11px,1.28cqw,17px)", lineHeight: copy.body.length > 700 ? 1.6 : 1.8, color: DOC.ink, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{copy.body}</p>
          ) : null}

          <p dir="rtl" style={{ margin: "6px 0 0", width: "100%", fontFamily: SERIF, fontSize: "clamp(13px,2cqw,28px)", fontWeight: 700, lineHeight: 1.8, color: DOC.blueDeep, ...WRAPS }}>
            {duaVerse.arabic}
          </p>
          {duaVerse.translation ? (
            <p style={{ margin: 0, width: "94%", fontSize: "clamp(9px,1.05cqw,14px)", lineHeight: 1.7, color: DOC.muted }}>{duaVerse.translation}</p>
          ) : null}
          {copy.duaText.trim() ? (
            <p style={{ margin: 0, width: "94%", fontSize: "clamp(11px,1.35cqw,18px)", lineHeight: 1.8, color: DOC.ink, ...WRAPS }}>{copy.duaText}</p>
          ) : null}
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 16, paddingTop: "1.5%", alignSelf: "end" }}>
          <div style={{ display: "grid", justifyItems: "center", gap: 5, textAlign: "center" }}>
            <span aria-hidden="true" style={{ width: "min(260px, 34cqw)", height: 1, background: DOC.line, marginBottom: 4 }} />
            {/* `motto` ships empty. An always-rendered span left a gap above
                the association's name on every certificate. */}
            {copy.motto.trim() ? (
              <span style={{ fontFamily: SERIF, fontSize: "clamp(13px,1.6cqw,23px)", fontWeight: 700, color: DOC.blue, ...WRAPS }}>{copy.motto}</span>
            ) : null}
            <span style={{ fontSize: "clamp(11px,1.3cqw,17px)", fontWeight: 800, color: DOC.ink, ...WRAPS }}>{copy.orgName}</span>
            {issuedDate ? (
              <span style={{ fontSize: "clamp(9px,1cqw,12px)", color: DOC.muted }}><bdi>{serial}</bdi> · {issuedDate}</span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/* The sheet's ground. Inline rather than a class so the PDF renderer needs no
   stylesheet. */
const GROUND = CERTIFICATE_GROUND;
