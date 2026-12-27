import { SYSTEM_LOGO_PATH, SYSTEM_BRAND_NAME } from "@/lib/ported-systems/brand";
import type { CSSProperties, ReactNode } from "react";
import { DOC, logoRibbon } from "./sheet-style";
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
 * ## What makes it read as issued
 *
 * Not ornament. An earlier draft of this sheet put a coloured rosette at the
 * foot, built from the logo's six squares, and a rosette is what a printable
 * template puts where a seal should be — it decorates the place instead of
 * filling it.
 *
 * What fills it is the record: who issued the certificate, under what number,
 * on what date in both calendars, over whose signature, and the association's
 * registration beneath. Four facts and a ruled line say "this was issued" more
 * than any medallion, and they are the part a holder would check.
 *
 * The rest is restraint — one double rule with corner ticks, one type scale,
 * the donor's name carrying the sheet, and the association's own name set as a
 * letterhead under the mark so the page is a document before it is a gift.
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
  /** The same day in the Hijri calendar; omitted when the runtime has no ICU for it. */
  issuedDateHijri?: string;
  serial?: string;
  /** The association's registered name, as the receipt carries it. */
  orgLegalName?: string;
  /** "Kocasinan V.D. 4100700457" — the registration line under the register. */
  orgRegistration?: string;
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
/** Latin inside an Arabic sheet: a serial, a tax number, a registered name. */
const LATIN: CSSProperties = { direction: "ltr", unicodeBidi: "isolate" };

/** A corner tick on the inner rule — the frame reads as drawn, not as a box. */
function Corner({ v, h }: { v: "top" | "bottom"; h: "start" | "end" }) {
  return (
    <span
      aria-hidden="true"
      style={{
        position: "absolute",
        [v]: -1,
        [h === "start" ? "insetInlineStart" : "insetInlineEnd"]: -1,
        width: "3.4cqw",
        height: "3.4cqw",
        [v === "top" ? "borderTop" : "borderBottom"]: `2px solid ${DOC.blue}`,
        [h === "start" ? "borderInlineStart" : "borderInlineEnd"]: `2px solid ${DOC.blue}`,
      } as CSSProperties}
    />
  );
}

export default function ThanksCertificate({
  donorName, copy, verse, duaVerse, dir, assetBase = "",
  issuedDate, issuedDateHijri, serial, orgLegalName, orgRegistration,
  aspect = "landscape",
}: ThanksCertificateProps) {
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
      <div aria-hidden="true" style={{ ...logoRibbon(7), flexShrink: 0 }} />

      {/* The frame: an outer blue rule, a light inner one, and four ticks. */}
      <div style={{ position: "relative", flex: 1, margin: "2.2cqw", border: `2px solid ${DOC.blue}`, display: "flex", minHeight: 0 }}>
        <div style={{ position: "relative", flex: 1, margin: "0.85cqw", border: `1px solid ${DOC.lineStrong}`, display: "flex", minHeight: 0 }}>
          <Corner v="top" h="start" />
          <Corner v="top" h="end" />
          <Corner v="bottom" h="start" />
          <Corner v="bottom" h="end" />

          <div
            className="cert-body"
            style={{
              position: "relative", flex: 1, minHeight: 0,
              padding: tall ? "3cqw 5.4cqw 2.4cqw" : "2cqw 5.4cqw 1.6cqw",
              display: "grid", gridTemplateRows: "auto minmax(0,1fr) auto",
              justifyItems: "center", textAlign: "center", boxSizing: "border-box",
            }}
          >
            {/* ── Letterhead ───────────────────────────────────────────────── */}
            <div style={{ display: "grid", justifyItems: "center", gap: "0.45cqw", width: "100%" }}>
              {/* The logo keeps its own colours on transparent ground: no plate
                  behind it, no glow. */}
              {/* eslint-disable-next-line @next/next/no-img-element -- sized as a share of the sheet, not in pixels */}
              <img src={assetBase + SYSTEM_LOGO_PATH} alt={SYSTEM_BRAND_NAME} style={{ width: tall ? "25cqw" : "15cqw", maxWidth: 182, height: "auto" }} />
              {orgLegalName?.trim() ? (
                <span style={{ ...LATIN, fontSize: "clamp(7px,0.82cqw,11px)", fontWeight: 700, letterSpacing: ".02em", color: DOC.muted, ...WRAPS }}>{orgLegalName}</span>
              ) : null}
              <span dir="rtl" style={{ marginTop: "0.5cqw", fontFamily: SERIF, fontSize: "clamp(10px,1.3cqw,17px)", color: DOC.muted }}>
                بسم الله الرحمن الرحيم
              </span>
            </div>

            {/* ── The award ────────────────────────────────────────────────── */}
            <div style={{ display: "grid", alignContent: "center", justifyItems: "center", gap: tall ? "2cqw" : "2.6cqw", width: "100%" }}>
              <div style={{ display: "grid", justifyItems: "center", gap: "0.5cqw", width: "100%" }}>
                <Rule />
                <p dir="rtl" style={{ margin: 0, width: "94%", fontFamily: SERIF, fontSize: "clamp(11px,1.62cqw,23px)", fontWeight: 700, lineHeight: 2, color: DOC.blueDeep, ...WRAPS }}>
                  {verse.arabic}
                </p>
                {verse.translation ? (
                  <p style={{ margin: 0, width: "84%", fontSize: "clamp(7px,0.88cqw,12px)", lineHeight: 1.7, color: DOC.muted, ...WRAPS }}>{verse.translation}</p>
                ) : null}
                <Rule />
              </div>

              <div style={{ display: "grid", justifyItems: "center", gap: "0.5cqw", width: "100%" }}>
                <span style={{ fontFamily: SERIF, fontSize: "clamp(13px,1.85cqw,26px)", fontWeight: 700, color: DOC.blue, lineHeight: 1.35, ...WRAPS }}>
                  {copy.title}
                </span>
                {/* `motto` ships empty and is editable in the dashboard. A
                    field the dashboard offers and the sheet never prints is a
                    form row that saves into nothing. */}
                {copy.motto.trim() ? (
                  <span style={{ fontFamily: SERIF, fontSize: "clamp(9px,1.08cqw,15px)", color: DOC.blue, ...WRAPS }}>{copy.motto}</span>
                ) : null}
                <span style={{ fontSize: "clamp(8px,1.02cqw,14px)", color: DOC.muted, ...WRAPS }}>{copy.nameLabel}</span>

                {/* The name line keeps its height when empty, so a certificate
                    printed before the donor typed a name has a rule to write on. */}
                <span
                  style={{
                    display: "grid", placeItems: "center", width: "84%", minHeight: "4.2cqw",
                    padding: "0 0 0.45cqw", borderBottom: `1.5px solid ${DOC.line}`,
                    fontFamily: SERIF,
                    fontSize: donorName.length > 42 ? "clamp(14px,2.15cqw,30px)" : "clamp(19px,3.3cqw,46px)",
                    fontWeight: 700, lineHeight: 1.35, color: DOC.ink, overflowWrap: "anywhere",
                  }}
                >
                  {donorName}
                </span>

                {copy.body.trim() ? (
                  <p style={{ margin: 0, width: "84%", fontSize: copy.body.length > 700 ? "clamp(8px,0.9cqw,12px)" : "clamp(9px,1.12cqw,15px)", lineHeight: 1.8, color: DOC.ink, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{copy.body}</p>
                ) : null}
              </div>

              <div style={{ display: "grid", justifyItems: "center", gap: "0.4cqw", width: "100%" }}>
                <p dir="rtl" style={{ margin: 0, width: "94%", fontFamily: SERIF, fontSize: "clamp(11px,1.5cqw,21px)", fontWeight: 700, lineHeight: 1.9, color: DOC.blueDeep, ...WRAPS }}>
                  {duaVerse.arabic}
                </p>
                {duaVerse.translation ? (
                  <p style={{ margin: 0, width: "84%", fontSize: "clamp(7px,0.88cqw,12px)", lineHeight: 1.7, color: DOC.muted, ...WRAPS }}>{duaVerse.translation}</p>
                ) : null}
                {copy.duaText.trim() ? (
                  <p style={{ margin: 0, width: "84%", fontSize: "clamp(8px,1cqw,14px)", lineHeight: 1.8, color: DOC.muted, ...WRAPS }}>{copy.duaText}</p>
                ) : null}
              </div>
            </div>

            {/* ── The register ─────────────────────────────────────────────── */}
            <div style={{ display: "grid", gap: "0.8cqw", width: "100%", paddingTop: "1.2cqw" }}>
              <div className="cert-register" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", alignItems: "end", gap: "2.4cqw", width: "100%" }}>
                <Field label={copy.certNoLabel}>
                  {serial ? <span style={{ ...LATIN, fontWeight: 800 }}>{serial}</span> : <Blank />}
                </Field>

                <Field label={copy.dateLabel}>
                  {issuedDate ? (
                    <span style={{ display: "grid", gap: 1, justifyItems: "center" }}>
                      <span style={{ ...LATIN, fontWeight: 800 }}>{issuedDate}</span>
                      {issuedDateHijri ? (
                        <span style={{ fontSize: "clamp(6px,0.74cqw,10px)", fontWeight: 400, color: DOC.muted }}>{issuedDateHijri}</span>
                      ) : null}
                    </span>
                  ) : (
                    <Blank />
                  )}
                </Field>

                {/* A space to sign in, then the rule, then who signs — the same
                    order as the receipt's signing blocks. */}
                <div style={{ display: "grid", gap: "0.35cqw", justifyItems: "center" }}>
                  <span aria-hidden="true" style={{ height: "2.4cqw" }} />
                  <span style={{ width: "100%", borderBottom: `1px solid ${DOC.ink}` }} />
                  <span style={{ fontSize: "clamp(7px,0.88cqw,12px)", fontWeight: 800, color: DOC.ink, ...WRAPS }}>
                    {copy.signatureLabel.trim() || copy.orgName}
                  </span>
                </div>
              </div>

              {/* The registration line: what turns a printed page into a
                  document issued by a registered association. */}
              {copy.orgName.trim() || orgRegistration?.trim() ? (
                <div style={{ display: "grid", gap: "0.2cqw", width: "100%", paddingTop: "0.5cqw", borderTop: `1px solid ${DOC.lineSoft}` }}>
                  {copy.orgName.trim() ? (
                    <span style={{ fontSize: "clamp(7px,0.92cqw,12px)", fontWeight: 800, color: DOC.ink, ...WRAPS }}>{copy.orgName}</span>
                  ) : null}
                  {orgRegistration?.trim() ? (
                    <span style={{ ...LATIN, fontSize: "clamp(6px,0.74cqw,10px)", color: DOC.muted, ...WRAPS }}>{orgRegistration}</span>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div aria-hidden="true" style={{ ...logoRibbon(4), flexShrink: 0 }} />
    </div>
  );
}

/** One labelled fact in the register. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gap: "0.35cqw", justifyItems: "center" }}>
      <span style={{ display: "grid", placeItems: "center", minHeight: "2.4cqw", fontSize: "clamp(8px,1cqw,13px)", color: DOC.ink }}>{children}</span>
      <span style={{ width: "100%", borderBottom: `1px solid ${DOC.ink}` }} />
      <span style={{ fontSize: "clamp(7px,0.88cqw,12px)", fontWeight: 800, color: DOC.muted, ...WRAPS }}>{label}</span>
    </div>
  );
}

function Blank() {
  return <span aria-hidden="true">&nbsp;</span>;
}

/** The hairline that brackets the opening verse. */
function Rule() {
  return <span aria-hidden="true" style={{ width: "34%", height: 1, background: DOC.line }} />;
}
