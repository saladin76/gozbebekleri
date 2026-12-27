import { SYSTEM_LOGO_PATH, SYSTEM_BRAND_NAME } from "@/lib/ported-systems/brand";
import type { CSSProperties, ReactNode } from "react";
import { DOC, SITE_RED, logoRibbon } from "./sheet-style";
import type { ReceiptCopy, ReceiptOrgData } from "@/lib/certificates/copy-defaults";

/**
 * The donation receipt.
 *
 * ## Why it is built this way
 *
 * The sheet this replaces was a commercial invoice: a letterhead split between
 * the logo on one side and a dark box carrying the document number on the
 * other, then a row of three bordered cells, then a row of two, then a
 * four-column ruled table with a line-number column, then the total at the
 * bottom, then two signature slots and a legal foot. It came from another
 * institution, and changing its colours left it the same document.
 *
 * Two people read a donation receipt, and neither of them is reading an
 * invoice. The donor wants to know that the gift arrived, how much it was, and
 * when. An auditor wants the association's registration, the serial, and the
 * total. So:
 *
 *   - the amount is the first thing on the sheet, not the last. It is what
 *     both readers look for, and everything else is a qualification of it;
 *   - the parties are a letter's "from / to" pair rather than two bands of
 *     bordered metadata, because a receipt is one party telling another what
 *     it received;
 *   - the lines are a list with leader dots, not a grid. A ruled table with a
 *     row-number column suits a hundred rows; a donation has two or three, and
 *     the rules were louder than the content;
 *   - there is one authentication block at the foot — the verification code
 *     beside the signing lines — instead of a signature strip and a separate
 *     legal foot, because they answer the same question;
 *   - a coloured masthead carries the logo and the title in both scripts, so
 *     the page is identifiable face-down on a desk.
 *
 * A receipt issued to a donor whose language is not Turkish is printed twice,
 * once in their language and once in Turkish (`receiptPagesFor`); `copyOf` and
 * `pairNote` are how each page says so.
 *
 * Responsive to its own width (container query `rcp`), so it also works as the
 * scaled preview inside the success page.
 */

export interface ReceiptLine {
  title: string;
  /** Donation kind: project / zakat / waqf / recurring — each is accounted differently. */
  kind: string;
  /** Formatted amount in the receipt's one currency. */
  amount: string;
}

export interface ReceiptSheetProps {
  copy: ReceiptCopy;
  org: ReceiptOrgData;
  receiptNo: string;
  issueDate: string;
  payMethod: string;
  payStatus: string;
  donorName: string;
  donorContact: string;
  lines: ReceiptLine[];
  totalAmount: string;
  amountInWords?: string;
  verifyCode: string;
  /** "1 / 2" on the donor-language copy, "2 / 2" on the Turkish, "1 / 1" alone. */
  copyOf: string;
  /** Shown only on the donor-language copy of a bilingual receipt. */
  pairNote: string;
  dir: "rtl" | "ltr";
  assetBase?: string;
}

const C = {
  ink: DOC.ink,
  blue: DOC.blue,
  muted: DOC.muted,
  line: DOC.line,
  lineSoft: DOC.lineSoft,
  wash: DOC.wash,
  paid: DOC.paid,
  total: SITE_RED,
};

const SANS = "var(--font-tajawal), Tajawal, Poppins, system-ui, sans-serif";
/** Labels: small, upright, never shouted. */
const LABEL: CSSProperties = { fontSize: 9.5, fontWeight: 800, color: C.muted };
/** Anything Latin inside an Arabic sheet: a number, an address, an e-mail. */
const LATIN: CSSProperties = { direction: "ltr", unicodeBidi: "isolate", textAlign: "start" };

export default function ReceiptSheet(props: ReceiptSheetProps) {
  const { copy, org, lines, dir, assetBase = "" } = props;

  return (
    <div
      className="rcp-sheet"
      dir={dir}
      style={{
        position: "relative", width: "100%", maxWidth: 810, margin: "0 auto",
        background: DOC.paper, border: `1px solid ${C.line}`,
        boxShadow: "0 22px 58px rgba(16,33,43,.16)",
        containerType: "inline-size", containerName: "rcp", overflow: "hidden",
        fontFamily: SANS, color: C.ink, boxSizing: "border-box",
      }}
    >
      {/* ── Letterhead ───────────────────────────────────────────────────
          The association on one side, the receipt's own number on the other.
          Its block used to sit halfway down the sheet as one half of a
          from/to pair, which read as a field rather than as whose document
          this is. The logo keeps its own colours on white: the title band
          below is blue, and a logo is not recoloured to suit a background. */}
      <div className="rcp-head" style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 14, padding: "18px 22px 14px" }}>
        <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- letterhead */}
          <img src={assetBase + SYSTEM_LOGO_PATH} alt={SYSTEM_BRAND_NAME} style={{ width: 164, maxWidth: "44cqw", height: "auto", marginBottom: 4 }} />
          {org.orgLegalName.trim() ? <Line bold>{org.orgLegalName}</Line> : null}
          {org.orgAddress.trim() ? <Line latin>{org.orgAddress}</Line> : null}
          {org.taxOffice.trim() || org.taxNo.trim() ? (
            <Line>
              {org.taxOffice.trim() ? <>{copy.taxOfficeLabel}: <b style={{ ...LATIN, fontWeight: 800 }}>{org.taxOffice}</b></> : null}
              {org.taxOffice.trim() && org.taxNo.trim() ? " · " : null}
              {org.taxNo.trim() ? <>{copy.taxLabel}: <b style={{ ...LATIN, fontWeight: 800 }}>{org.taxNo}</b></> : null}
            </Line>
          ) : null}
          {org.orgContact.trim() ? <Line latin>{org.orgContact}</Line> : null}
        </div>
        <div style={{ display: "grid", gap: 3, justifyItems: "end", textAlign: "end" }}>
          <span style={LABEL}>{copy.receiptNoLabel}</span>
          <b style={{ ...LATIN, textAlign: "end", fontSize: 16, fontWeight: 900, color: C.blue }}>{props.receiptNo}</b>
        </div>
      </div>

      {/* ── Title band ─────────────────────────────────────────────────────
          The band carries the title alone. The association's logo keeps its
          own colours on white below it: on the band it would need the white
          lockup, and a logo is not to be recoloured to suit a background. */}
      <div className="rcp-mast" style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 10, padding: "14px 22px", background: C.blue, color: "#fff" }}>
        <span style={{ fontSize: 18, fontWeight: 900, letterSpacing: "-.01em" }}>{copy.docTitle}</span>
        {/* The Latin line names the document for a reader of either script.
            On the Turkish page it would only repeat the title beside it. */}
        {copy.docTitleLatin.trim() && copy.docTitleLatin.toLocaleLowerCase("tr") !== copy.docTitle.toLocaleLowerCase("tr") && !copy.docTitleLatin.toLocaleLowerCase("tr").startsWith(copy.docTitle.toLocaleLowerCase("tr")) ? (
          <span style={{ ...LATIN, fontSize: 9.5, fontWeight: 700, color: "rgba(255,255,255,.78)" }}>{copy.docTitleLatin}</span>
        ) : null}
      </div>
      <div aria-hidden="true" style={logoRibbon(4)} />

      {/* ── The amount, first ────────────────────────────────────────────── */}
      <div className="rcp-amount" style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 14, padding: "20px 22px 18px", borderBottom: `1px solid ${C.line}` }}>
        <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
          <span style={LABEL}>{copy.totalLabel}</span>
          <b style={{ ...LATIN, fontSize: "clamp(30px,6cqw,44px)", fontWeight: 900, lineHeight: 1.05, color: C.total }}>{props.totalAmount}</b>
          {props.amountInWords ? (
            <span style={{ fontSize: 11, fontWeight: 700, color: C.muted }}>{copy.wordsLabel} {props.amountInWords}</span>
          ) : null}
        </div>
        <div className="rcp-facts" style={{ display: "grid", gridTemplateColumns: "auto auto", columnGap: 12, rowGap: 7, alignItems: "baseline", textAlign: "start" }}>
          <Fact label={copy.statusLabel}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontWeight: 900, color: C.paid }}>
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12.5 9.5 18 20 7" /></svg>
              {props.payStatus}
            </span>
          </Fact>
          <Fact label={copy.dateLabel}><span style={LATIN}>{props.issueDate}</span></Fact>
          <Fact label={copy.methodLabel}>{props.payMethod}</Fact>
          {/* The receipt number is in the letterhead, opposite the association.
              Printed here as well it appeared twice on one sheet, which reads
              as a mistake rather than as a cross-reference. */}
        </div>
      </div>

      {/* ── The donor ────────────────────────────────────────────────────
          This was a from/to pair: the association's block — its logo, its
          registered name, its address and its registration — beside the
          donor's. The association's side was removed at the owner's request,
          so what is left is the donor, across the sheet. */}
      <div style={{ display: "grid", gap: 4, padding: "14px 22px", minWidth: 0, borderBottom: `1px solid ${C.line}` }}>
        <span style={LABEL}>{copy.donorLabel}</span>
        <Line bold>{props.donorName}</Line>
        {props.donorContact.trim() ? <Line latin>{props.donorContact}</Line> : null}
      </div>

      {/* ── What was given ───────────────────────────────────────────────── */}
      <div style={{ padding: "16px 22px 18px", borderBottom: `1px solid ${C.line}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, paddingBottom: 6, marginBottom: 10, borderBottom: `1px solid ${C.line}` }}>
          <span style={LABEL}>{copy.colItem}</span>
          <span style={LABEL}>{copy.colAmount}</span>
        </div>
        {lines.length ? (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 9 }}>
            {lines.map((line, index) => (
              <li key={index} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", alignItems: "baseline", gap: 10 }}>
                <span style={{ display: "flex", alignItems: "baseline", gap: 8, minWidth: 0 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, overflowWrap: "anywhere" }}>{line.title}</span>
                  <span className="rcp-kind" style={{ fontSize: 10.5, fontWeight: 700, color: C.muted, flexShrink: 0 }}>{line.kind}</span>
                  {/* The leader: a rule, not a table border, so the eye runs
                      from the item to its amount without a grid around it. */}
                  <span aria-hidden="true" style={{ flex: 1, minWidth: 18, alignSelf: "center", borderBottom: `1px dotted ${C.line}` }} />
                </span>
                <b style={{ ...LATIN, fontSize: 13.5, fontWeight: 900, whiteSpace: "nowrap" }}>{line.amount}</b>
              </li>
            ))}
          </ul>
        ) : (
          <div style={{ display: "grid", gap: 5, padding: "14px 0", textAlign: "center" }}>
            <span style={{ fontSize: 12.5, fontWeight: 800, color: C.muted }}>{copy.emptyTitle}</span>
            <span style={{ fontSize: 11, color: C.muted }}>{copy.emptyHint}</span>
          </div>
        )}
        {lines.length ? (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, marginTop: 12, paddingTop: 8, borderTop: `2px solid ${C.ink}` }}>
            <b style={{ fontSize: 12.5, fontWeight: 900 }}>{copy.totalLabel}</b>
            <b style={{ ...LATIN, fontSize: 15, fontWeight: 900, color: C.total }}>{props.totalAmount}</b>
          </div>
        ) : null}
      </div>

      {/* ── Authentication ───────────────────────────────────────────────── */}
      <div className="rcp-auth" style={{ display: "grid", gridTemplateColumns: "auto 1fr", alignItems: "end", gap: 18, padding: "18px 22px 14px" }}>
        <div style={{ display: "grid", gap: 3, padding: "7px 12px", border: `1px solid ${C.line}`, background: C.wash }}>
          <span style={LABEL}>{copy.verifyLabel}</span>
          <b style={{ ...LATIN, fontSize: 13, fontWeight: 900, letterSpacing: ".06em" }}>{props.verifyCode}</b>
        </div>
        {/* One signing slot. There were two — a general manager and a
            responsible accountant — and neither carried a name, so the receipt
            went out with two blank rules and no one identified on it. */}
        <div style={{ display: "grid", gap: 6, justifyItems: "center" }}>
          <span aria-hidden="true" style={{ height: 26 }} />
          <span style={{ width: "88%", borderBottom: `1px solid ${C.line}` }} />
          {copy.signatoryName.trim() ? (
            <span style={{ fontSize: 12, fontWeight: 900 }}>{copy.signatoryName}</span>
          ) : null}
          {copy.signatureLabel.trim() ? (
            <span style={{ fontSize: 10.5, fontWeight: 700, color: C.muted }}>{copy.signatureLabel}</span>
          ) : null}
        </div>
      </div>

      {/* ── Foot ─────────────────────────────────────────────────────────── */}
      <div className="rcp-foot" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", alignItems: "center", gap: 12, padding: "10px 22px 12px", borderTop: `1px solid ${C.lineSoft}` }}>
        <div style={{ display: "grid", gap: 3, minWidth: 0 }}>
          {copy.legalNote.trim() ? <span style={{ fontSize: 10, lineHeight: 1.75, color: C.muted }}>{copy.legalNote}</span> : null}
          {props.pairNote.trim() ? <span style={{ fontSize: 9.5, fontWeight: 700, color: C.muted }}>{props.pairNote}</span> : null}
        </div>
        <span style={{ ...LATIN, justifySelf: "end", fontSize: 9.5, fontWeight: 800, color: C.muted, whiteSpace: "nowrap" }}>{props.copyOf}</span>
      </div>

      <div aria-hidden="true" style={logoRibbon(5)} />
    </div>
  );
}

/**
 * A labelled fact in the amount band.
 *
 * The label and the value are cells of the band's own two-column grid, not of
 * a grid each: a row that sizes its own columns cannot line its value up with
 * the row above it, and four facts with four different label widths read as
 * four separate scraps.
 */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <span style={{ ...LABEL, justifySelf: "start" }}>{label}</span>
      <span style={{ justifySelf: "start", fontSize: 12.5, fontWeight: 700 }}>{children}</span>
    </>
  );
}

function Line({ children, bold, latin }: { children: ReactNode; bold?: boolean; latin?: boolean }) {
  return (
    <span style={{ fontSize: bold ? 12.5 : 10.5, fontWeight: bold ? 900 : 400, lineHeight: 1.6, color: bold ? C.ink : C.muted, overflowWrap: "anywhere", ...(latin ? LATIN : null) }}>
      {children}
    </span>
  );
}

/** The template's container-query rules, shared by the print page and the PDF. */
export const RECEIPT_RESPONSIVE_CSS = `
@container rcp (max-width: 560px) {
  .rcp-mast { flex-wrap: wrap !important; }
  .rcp-amount { flex-direction: column !important; align-items: stretch !important; }
  .rcp-head { flex-direction: column !important; }
  .rcp-auth { grid-template-columns: minmax(0,1fr) !important; gap: 26px !important; }
  .rcp-foot { grid-template-columns: minmax(0,1fr) !important; }
  .rcp-kind { display: none !important; }
}`;
