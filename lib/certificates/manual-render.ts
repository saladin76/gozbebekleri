import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { localeDirection, type AnyLocale as SupportedLocale } from "@/lib/ported-systems/locales";
import { messagesFor } from "../../i18n/locale-messages";
import { getReceiptCopy, getThanksCopy, getWaqfCopy, loadCopyOverrides } from "./copy";
import { certificateIssuer, certificateVerse, documentDate, type ThanksDocument, type WaqfDocument, type ReceiptDocument } from "./documents";
import { hijriDate } from "./hijri";
import { renderReceiptHtml, renderThanksHtml, renderWaqfHtml } from "./render";
import { receiptMoney } from "../templates/receipt-localization";
import { htmlToPdf } from "./pdf";
import { MANUAL_DOCUMENT_TEXT } from "./manual-copy";
import type { ManualCertificateInput } from "./manual-input";
import { fillBodyTokens } from "./body-tokens";
import { WaqfDeclarationMissingError, waqfDeclarationMissing } from "./waqf-declaration";

export { WaqfDeclarationMissingError, waqfDeclarationMissing } from "./waqf-declaration";

export type ManualDocument = ThanksDocument | WaqfDocument | ReceiptDocument;
export type ManualPreview = { document: ManualDocument; expiresAt: number; signature: string };
export function signManualPreview(input: ManualCertificateInput, document: ManualDocument): ManualPreview {
  const expiresAt = Date.now() + 1_800_000;
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("DOCUMENT_SIGNING_NOT_CONFIGURED");
  const signature = createHmac("sha256", secret).update(`manual-preview:${expiresAt}:${JSON.stringify(input)}:${JSON.stringify(document)}`).digest("hex");
  return { document, expiresAt, signature };
}
export function verifyManualPreview(input: ManualCertificateInput, value: unknown): value is ManualPreview {
  if (!value || typeof value !== "object" || !process.env.NEXTAUTH_SECRET) return false;
  const preview = value as ManualPreview;
  if (typeof preview.signature !== "string" || !preview.document || typeof preview.document !== "object" || !Number.isFinite(preview.expiresAt) || preview.expiresAt < Date.now() || preview.expiresAt > Date.now() + 1_800_000 || !/^[a-f0-9]{64}$/.test(preview.signature)) return false;
  const expected = createHmac("sha256", process.env.NEXTAUTH_SECRET).update(`manual-preview:${preview.expiresAt}:${JSON.stringify(input)}:${JSON.stringify(preview.document)}`).digest("hex");
  return timingSafeEqual(Buffer.from(expected), Buffer.from(preview.signature));
}
export function issuedDocumentToken(id: string): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("DOCUMENT_SIGNING_NOT_CONFIGURED");
  return createHmac("sha256", secret).update(`manual-certificate:${id}`).digest("hex");
}
export function issuedDocumentTokenMatches(id: string, token: string | null): boolean {
  if (!token || !/^[a-f0-9]{64}$/.test(token) || !process.env.NEXTAUTH_SECRET) return false;
  return timingSafeEqual(Buffer.from(issuedDocumentToken(id)), Buffer.from(token));
}
export async function buildManualDocument(input: ManualCertificateInput, id: string, serial: string): Promise<ManualDocument> {
  const locale = input.locale as SupportedLocale, dir = localeDirection(locale);
  const date = documentDate(new Date(`${input.issueDate}T12:00:00Z`), locale);
  const overrides = await loadCopyOverrides();
  if (input.kind === "THANKS") {
    const [copy, issuer] = await Promise.all([getThanksCopy(locale, overrides), certificateIssuer(locale, overrides)]);
    return { kind: "thanks", certificateId: id, donationId: "", serial, issuedDate: date, donorName: input.recipientName || input.donorName, copy: { ...copy, body: [fillBodyTokens(copy.body, { project: input.projectTitle }), input.amount > 0 ? receiptMoney(input.amount, input.currency, locale) : "", input.note].filter(Boolean).join("\n") }, verse: certificateVerse(locale, "baqarah_261"), duaVerse: certificateVerse(locale, "baqarah_110"), issuedDateHijri: hijriDate(new Date(`${input.issueDate}T12:00:00Z`), locale), ...issuer, locale, dir };
  }
  if (input.kind === "SHARE" || input.kind === "METER") {
    const waqfCopy = await getWaqfCopy(locale, overrides);
    if (waqfDeclarationMissing(waqfCopy)) throw new WaqfDeclarationMissingError();
    return { kind: "waqf", certificateId: id, donationId: "", serial, unit: input.kind === "METER" ? "meter" : "share", count: input.count, total: receiptMoney(input.amount, input.currency, locale), donorName: input.donorName, onBehalf: input.dedicatedTo || input.recipientName, certNo: serial, certDate: date, details: [input.projectTitle, input.note].filter(Boolean).join("\n"), copy: waqfCopy, locale, dir };
  }
  const bilingual = locale !== "tr";
  const page = async (lang: SupportedLocale, index: number, total: number): Promise<ReceiptDocument> => {
    const { copy, org } = await getReceiptCopy(lang, overrides);
    const texts = messagesFor(lang) as Record<string, Record<string, string>>;
    const method = input.paymentMethod === "CASH" ? MANUAL_DOCUMENT_TEXT[lang][4] : input.paymentMethod === "BANK_TRANSFER" ? texts.cart.bankTransfer : texts.cart.card;
    return {
      kind: "receipt",
      donationId: "",
      receiptNo: serial,
      verifyCode: id.slice(-8).toUpperCase(),
      issueDate: documentDate(new Date(`${input.issueDate}T12:00:00Z`), lang),
      payMethod: method,
      payStatus: copy.statusPaid,
      donorName: input.donorName,
      donorContact: [input.email, input.phone].filter(Boolean).join(" · "),
      lines: [{ title: input.projectTitle, kind: copy.kindDonation, amount: receiptMoney(input.amount, input.currency, lang) }],
      totalAmount: receiptMoney(input.amount, input.currency, lang),
      copy: { ...copy, docTitle: `${copy.docTitle} · ${MANUAL_DOCUMENT_TEXT[lang][3]}` },
      org,
      copyOf: `${index} / ${total}`,
      // The note the operator typed belongs on the donor's own copy only; the
      // Turkish page carries the standard pairing line instead.
      pairNote: lang === locale ? input.note : "",
      locale: lang,
      dir: localeDirection(lang),
    };
  };
  const donorPage = await page(locale, 1, bilingual ? 2 : 1);
  return bilingual ? { ...donorPage, pair: await page("tr", 2, 2) } : donorPage;
}
export function manualDocumentTitle(document: ManualDocument): string {
  return document.kind === "thanks" ? document.copy.title : document.kind === "receipt" ? document.copy.docTitle : `${document.copy.certWord} ${document.unit === "meter" ? document.copy.meterUnitTitle : document.copy.shareUnitTitle}`;
}
export function manualDocumentHtml(document: ManualDocument, origin: string): Promise<string> {
  if (document.kind === "thanks") return renderThanksHtml(document, origin);
  if (document.kind === "waqf") return renderWaqfHtml(document, origin);
  // `pair` is absent on receipts issued before the manual path became
  // bilingual, which therefore still render as the one page they were.
  return renderReceiptHtml(document.pair ? [document, document.pair] : [document], origin);
}
export async function manualDocumentPdf(document: ManualDocument, origin: string) {
  return { pdf: await htmlToPdf(await manualDocumentHtml(document, origin), { landscape: document.kind !== "receipt", marginMm: document.kind === "receipt" ? 8 : document.kind === "waqf" ? 4 : 0 }), filename: `${document.kind}-${document.kind === "receipt" ? document.receiptNo : document.serial}.pdf` };
}
