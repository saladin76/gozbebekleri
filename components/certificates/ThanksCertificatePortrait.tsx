import { SYSTEM_LOGO_PATH, SYSTEM_BRAND_NAME } from "@/lib/ported-systems/brand";
import type { CSSProperties } from "react";
import { CERTIFICATE_GROUND, DOC, logoRibbon } from "./sheet-style";
import type { ThanksCertificateProps } from "./ThanksCertificate";

/**
 * The thank-you certificate, portrait  `شهادة الشكر - احتياطي بالطول.dc.html`.
 *
 * The alternate layout: the landscape sheet is the one issued to donors and
 * emailed; this one is offered inside the dashboard only, for an admin who
 * wants a tall frame. Same props, same wording, laid out for A4 portrait.
 */

/* The portrait sheet is the same certificate turned upright, so it wears the
   same identity as the landscape one: our blue, the logo's squares, white
   paper. It carried the other institution's gold and wine. */
const RULE = DOC.line;
/** Verses, names and titles wrap: see the note in ThanksCertificate.tsx. */
const WRAPS: CSSProperties = { whiteSpace: "normal", overflowWrap: "anywhere" };
const SERIF = "var(--font-amiri), Amiri, serif";
const SANS = "var(--font-cairo), Cairo, system-ui, sans-serif";

const GROUND = CERTIFICATE_GROUND;

const corner = (v: "top" | "bottom", h: "start" | "end"): CSSProperties => ({
  position: "absolute",
  [v]: "2.4%",
  [h === "start" ? "insetInlineStart" : "insetInlineEnd"]: "2.4%",
  width: 92,
  height: 92,
  [v === "top" ? "borderTop" : "borderBottom"]: `4px solid ${DOC.blue}`,
  [h === "start" ? "borderInlineStart" : "borderInlineEnd"]: `4px solid ${DOC.blue}`,
});

export default function ThanksCertificatePortrait({ donorName, copy, verse, duaVerse, dir, assetBase = "", issuedDate, serial }: ThanksCertificateProps) {

  return (
    <div
      className="cert-sheet cert-sheet-portrait"
      dir={dir}
      style={{ position: "relative", width: "100%", maxWidth: 760, margin: "0 auto", aspectRatio: "1/1.414", containerType: "inline-size", background: DOC.paper, boxShadow: "0 26px 70px rgba(16,33,43,.18)", overflow: "hidden", fontFamily: SANS, lineHeight: 1.5, colorScheme: "light", color: DOC.ink }}
    >
      <div aria-hidden="true" style={GROUND} />

      {/* The six logo squares at the head, as on the landscape sheet. */}
      <div aria-hidden="true" style={{ ...logoRibbon(), position: "absolute", insetInline: 0, top: 0 }} />

      {/* One rule and four brackets. The three nested gold rules that stood
          here were the other institution's plaque. */}
      <div aria-hidden="true" style={{ position: "absolute", inset: "3.2%", border: `1.5px solid ${RULE}` }} />
      <div aria-hidden="true" style={corner("top", "start")} />
      <div aria-hidden="true" style={corner("top", "end")} />
      <div aria-hidden="true" style={corner("bottom", "start")} />
      <div aria-hidden="true" style={corner("bottom", "end")} />

      <div style={{ position: "relative", height: "100%", padding: "8.5% 10% 7%", display: "grid", gridTemplateRows: "auto auto 1fr auto", textAlign: "center", boxSizing: "border-box" }}>
        <div style={{ display: "grid", justifyItems: "center", gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- letterhead */}
          <img src={assetBase + SYSTEM_LOGO_PATH} alt={SYSTEM_BRAND_NAME} style={{ width: "30%", maxWidth: 190, height: "auto" }} />
          <span dir="rtl" style={{ fontFamily: SERIF, fontSize: "clamp(11px,2cqw,15px)", color: "#10212B" }}>بسم الله الرحمن الرحيم</span>
          <p dir="rtl" style={{ margin: 0, width: "100%", fontFamily: SERIF, fontSize: "clamp(10px,2cqw,16px)", fontWeight: 700, lineHeight: 1.9, color: DOC.blueDeep, ...WRAPS }}>{verse.arabic}</p>
          {verse.translation ? <p style={{ margin: 0, width: "94%", fontSize: "clamp(9px,1.4cqw,12px)", lineHeight: 1.7, color: DOC.blueDeep, }}>{verse.translation}</p> : null}
        </div>

        <div style={{ display: "grid", justifyItems: "center", gap: 16, paddingTop: "4%" }}>
          <h1 style={{ margin: 0, fontFamily: SERIF, fontSize: "clamp(38px,9.6cqw,78px)", fontWeight: 700, letterSpacing: ".04em", color: DOC.blue, lineHeight: 1.7, ...WRAPS }}>{copy.title}</h1>
        </div>

        <div style={{ display: "grid", alignContent: "center", justifyItems: "center", gap: "3.4%" }}>
          <div style={{ display: "grid", justifyItems: "center", gap: 10, width: "84%" }}>
            <span style={{ fontSize: "clamp(10px,1.9cqw,14px)", fontWeight: 700, color: DOC.muted, ...WRAPS }}>{copy.nameLabel}</span>
            <span style={{ display: "grid", placeItems: "center", width: "100%", minHeight: 46, padding: "4px 6px", fontSize: "clamp(14px,3.4cqw,27px)", fontWeight: 800, color: "#10212B", overflowWrap: "anywhere" }}>{donorName}</span>
          </div>

          <p style={{ margin: 0, width: "94%", fontSize: "clamp(10px,2cqw,15px)", lineHeight: 2.1, color: DOC.ink }}>{copy.body}</p>

          <p dir="rtl" style={{ margin: "1.8% 0 0", width: "100%", fontFamily: SERIF, fontSize: "clamp(11px,2.4cqw,20px)", fontWeight: 700, lineHeight: 1.9, color: DOC.blueDeep, ...WRAPS }}>{duaVerse.arabic}</p>
          {duaVerse.translation ? <p style={{ margin: 0, width: "92%", fontSize: "clamp(9px,1.4cqw,12px)", lineHeight: 1.7, color: DOC.blueDeep, }}>{duaVerse.translation}</p> : null}
          <p style={{ margin: 0, width: "92%", fontSize: "clamp(10px,2.15cqw,17px)", lineHeight: 2, color: DOC.ink }}>{copy.duaText}</p>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, paddingTop: "3%" }}>
          
          <div style={{ display: "grid", justifyItems: "end", gap: 6, textAlign: "end" }}>
            {copy.motto.trim() ? <span style={{ fontFamily: SERIF, fontSize: "clamp(13px,2.7cqw,22px)", fontWeight: 700, color: DOC.blue, ...WRAPS }}>{copy.motto}</span> : null}
            <span style={{ fontSize: "clamp(9px,1.6cqw,13px)", fontWeight: 700, color: DOC.ink, ...WRAPS }}>{copy.orgName}</span>
            {issuedDate && <span style={{ fontSize: "clamp(9px,1.3cqw,11px)", color: DOC.muted }}><bdi>{serial}</bdi> · {issuedDate}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
