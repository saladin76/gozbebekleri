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
/**
 * Anything Latin inside an Arabic sheet: a number, an address, an e-mail.
 *
 * `direction: ltr` is what keeps "+90 212 288 59 30" from being reordered, but
 * it also redefines what "start" means for that element — so a Latin line in a
 * right-to-left column used to align itself to the LEFT while the Arabic lines
 * above it sat on the right. Inline runs are unaffected; a line of its own
 * needs its alignment stated in the sheet's direction, which `latinLine` does.
 */
const LATIN: CSSProperties = { direction: "ltr", unicodeBidi: "isolate" };
const latinLine = (dir: "rtl" | "ltr", align: "start" | "end" = "start"): CSSProperties => ({
  ...LATIN,
  textAlign: (align === "start") === (dir === "rtl") ? "right" : "left",
});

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
          One top zone, not three.

          The sheet had a white letterhead, then a blue title band, then the
          amount — three different signals saying "this is the top", stacked.
          The title belongs with the letterhead: a document names itself where
          it names its issuer. So one band carries the association on one side
          and what the document is, its number and its date on the other, and
          the ribbon below closes it.

          The logo keeps its own colours on the paper: the title is set in
          blue rather than reversed out of a blue bar, so nothing has to be
          recoloured to sit on a background. */}
      <div className="rcp-head" style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 20, padding: "20px 22px 16px" }}>
        <div style={{ display: "grid", gap: 4, minWidth: 0, flex: "1 1 260px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- letterhead */}
          <img src={assetBase + SYSTEM_LOGO_PATH} alt={SYSTEM_BRAND_NAME} style={{ width: 160, maxWidth: "42cqw", height: "auto", marginBottom: 4 }} />
          {org.orgLegalName.trim() ? <Line bold dir={dir}>{org.orgLegalName}</Line> : null}
          {org.orgAddress.trim() ? <Line latin dir={dir}>{org.orgAddress}</Line> : null}
          {org.taxOffice.trim() || org.taxNo.trim() ? (
            <Line dir={dir}>
              {org.taxOffice.trim() ? <>{copy.taxOfficeLabel}: <b style={{ ...LATIN, fontWeight: 800 }}>{org.taxOffice}</b></> : null}
              {org.taxOffice.trim() && org.taxNo.trim() ? " · " : null}
              {org.taxNo.trim() ? <>{copy.taxLabel}: <b style={{ ...LATIN, fontWeight: 800 }}>{org.taxNo}</b></> : null}
            </Line>
          ) : null}
          {org.orgContact.trim() ? <Line latin dir={dir}>{org.orgContact}</Line> : null}
        </div>

        <div style={{ display: "grid", gap: 10, justifyItems: "end", textAlign: "end", flex: "0 1 auto" }}>
          <div style={{ display: "grid", gap: 2, justifyItems: "end" }}>
            <span style={{ fontSize: 21, fontWeight: 900, lineHeight: 1.2, color: C.blue }}>{copy.docTitle}</span>
            {copy.docTitleLatin.trim() && !copy.docTitleLatin.toLocaleLowerCase("tr").startsWith(copy.docTitle.toLocaleLowerCase("tr")) ? (
              <span style={{ ...latinLine(dir, "end"), fontSize: 9.5, fontWeight: 700, color: C.muted }}>{copy.docTitleLatin}</span>
            ) : null}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "auto auto", columnGap: 10, rowGap: 4, alignItems: "baseline" }}>
            <Fact label={copy.receiptNoLabel}><b style={{ ...LATIN, fontWeight: 900, color: C.ink }}>{props.receiptNo}</b></Fact>
            <Fact label={copy.dateLabel}><span style={LATIN}>{props.issueDate}</span></Fact>
          </div>
        </div>
      </div>
      <div aria-hidden="true" style={logoRibbon(4)} />

      {/* ── Who gave, and how much ───────────────────────────────────────
          One line answers the receipt's question. The donor sat in a band of
          his own with two short lines in it, and the amount in another band
          beside four stacked facts; the two halves of the same fact were two
          strips apart. */}
      <div className="rcp-core" style={{ display: "grid", gridTemplateColumns: "1fr auto", alignItems: "end", gap: 18, padding: "18px 22px", borderBottom: `1px solid ${C.line}` }}>
        <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
          <span style={LABEL}>{copy.donorLabel}</span>
          <b style={{ fontSize: 15, fontWeight: 900, overflowWrap: "anywhere" }}>{props.donorName}</b>
          {props.donorContact.trim() ? (
            <span style={{ ...latinLine(dir), fontSize: 10.5, color: C.muted, overflowWrap: "anywhere" }}>{props.donorContact}</span>
          ) : null}
        </div>
        <div style={{ display: "grid", gap: 4, justifyItems: "end", textAlign: "end" }}>
          <span style={LABEL}>{copy.totalLabel}</span>
          <b style={{ ...latinLine(dir, "end"), fontSize: "clamp(28px,5.4cqw,40px)", fontWeight: 900, lineHeight: 1.05, color: C.total }}>{props.totalAmount}</b>
          <span style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center", gap: 8, fontSize: 11.5, fontWeight: 700, color: C.muted }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 900, color: C.paid }}>
              <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12.5 9.5 18 20 7" /></svg>
              {props.payStatus}
            </span>
            <span aria-hidden="true">·</span>
            {props.payMethod}
          </span>
          {props.amountInWords ? (
            <span style={{ fontSize: 10.5, fontWeight: 700, color: C.muted }}>{copy.wordsLabel} {props.amountInWords}</span>
          ) : null}
        </div>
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

      {/* ── Who signs, and how to check it ───────────────────────────────
          The verification code and the signature answer one question — is
          this receipt genuine — and sat in two strips with a separate legal
          foot under them. One zone: what the sheet has to say on one side,
          who issued it on the other. */}
      <div className="rcp-close" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", alignItems: "end", gap: 20, padding: "18px 22px 14px" }}>
        <div style={{ display: "grid", gap: 6, minWidth: 0, alignContent: "end" }}>
          <span style={{ display: "inline-flex", alignItems: "baseline", gap: 7, justifySelf: "start" }}>
            <span style={LABEL}>{copy.verifyLabel}</span>
            <b style={{ ...LATIN, fontSize: 12.5, fontWeight: 900, letterSpacing: ".06em" }}>{props.verifyCode}</b>
          </span>
          {copy.legalNote.trim() ? <span style={{ fontSize: 10, lineHeight: 1.75, color: C.muted }}>{copy.legalNote}</span> : null}
          {props.pairNote.trim() ? <span style={{ fontSize: 9.5, fontWeight: 700, color: C.muted }}>{props.pairNote}</span> : null}
          <span style={{ ...latinLine(dir), fontSize: 9.5, fontWeight: 800, color: C.muted }}>{props.copyOf}</span>
        </div>

        {/* One signing slot. There were two — a general manager and a
            responsible accountant — and neither carried a name, so the receipt
            went out with two blank rules and no one identified on it. */}
        <div style={{ display: "grid", gap: 5, justifyItems: "center", minWidth: 190 }}>
          <span aria-hidden="true" style={{ height: 30 }} />
          <span style={{ width: "100%", borderBottom: `1px solid ${C.line}` }} />
          {copy.signatoryName.trim() ? (
            <span style={{ fontSize: 12, fontWeight: 900 }}>{copy.signatoryName}</span>
          ) : null}
          {copy.signatureLabel.trim() ? (
            <span style={{ fontSize: 10.5, fontWeight: 700, color: C.muted }}>{copy.signatureLabel}</span>
          ) : null}
        </div>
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

function Line({ children, bold, latin, dir }: { children: ReactNode; bold?: boolean; latin?: boolean; dir: "rtl" | "ltr" }) {
  return (
    <span style={{ fontSize: bold ? 12.5 : 10.5, fontWeight: bold ? 900 : 400, lineHeight: 1.6, color: bold ? C.ink : C.muted, overflowWrap: "anywhere", ...(latin ? latinLine(dir) : null) }}>
      {children}
    </span>
  );
}

/** The template's container-query rules, shared by the print page and the PDF. */
export const RECEIPT_RESPONSIVE_CSS = `
@container rcp (max-width: 560px) {
  .rcp-head { flex-direction: column !important; }
  .rcp-core { grid-template-columns: minmax(0,1fr) !important; }
  .rcp-close { grid-template-columns: minmax(0,1fr) !important; gap: 26px !important; }
  .rcp-kind { display: none !important; }
}`;
