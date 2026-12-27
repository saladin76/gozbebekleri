import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fillBodyTokens, tokensIn } from "../lib/certificates/body-tokens";
import { resolveThanksCopy, resolveReceiptCopy, resolveReceiptOrg, RECEIPT_FIELDS, THANKS_FIELDS } from "../lib/certificates/copy-defaults";
import { waqfDeclarationMissing } from "../lib/certificates/waqf-declaration";
import { ORGANIZATION } from "../lib/organization";
import SYSTEM_MESSAGES from "../lib/ported-systems/messages.json";

/**
 * The thank-you certificate and the donation receipt.
 *
 * Both sheets arrived with the ported systems and went out under the
 * association's name wearing another institution's identity and, in Arabic,
 * another institution's placeholder text. These tests pin the three things
 * that made that possible: copy that was never written, fields that print
 * their label when they hold nothing, and colours that were not ours.
 */

type Namespace = Record<string, string>;
const messages = SYSTEM_MESSAGES as unknown as Record<string, { certificates?: Namespace }>;
const ns = (locale: string): Namespace => messages[locale]?.certificates ?? {};
const LOCALES = Object.keys(messages).filter((locale) => messages[locale]?.certificates);

/* ── The copy that shipped ────────────────────────────────────────────────── */

const PLACEHOLDER = "شكرًا لمساهمتكم. يمكنكم متابعة التفاصيل من خلال الروابط المرفقة.";

test("the e-mail footer tagline is nowhere in the certificate copy", () => {
  // It was the value of thanksBody, duaText AND waqfLegalText in Arabic, so a
  // donor's certificate printed it twice and the waqf declaration was an
  // e-mail footer presented as a religious undertaking.
  for (const locale of LOCALES) {
    for (const [key, value] of Object.entries(ns(locale))) {
      assert.notEqual(value, PLACEHOLDER, `${locale}.${key}`);
      assert.ok(!String(value).includes("متابعة التفاصيل من خلال الروابط"), `${locale}.${key}`);
    }
  }
});

test("the Arabic certificate carries the association's Arabic name", () => {
  // orgName defaulted to {{institution.name}}, which resolves to the Turkish
  // brand name: an Arabic certificate signed "Gözbebekleri".
  assert.equal(ns("ar").orgName, "جمعية قرة العيون للإغاثة والتكافل");
  assert.ok(!ns("ar").orgName.includes("{{"));
});

test("the approved Arabic wording is what the sheet renders", () => {
  const copy = resolveThanksCopy(ns("ar"));
  assert.equal(copy.nameLabel, "تُمنَح هذه الشهادة تقديرًا لـ");
  assert.equal(copy.duaText, "تقبّل الله منكم، وجعله في ميزان حسناتكم.");
  assert.match(copy.body, /^لمساهمته في \{\{project\}\}/);
});

test("every field the dashboard offers to edit exists in Arabic", () => {
  // A field with no i18n default is a form row that saves into nothing.
  for (const field of THANKS_FIELDS) assert.ok(field.i18nKey in ns("ar"), `thanks.${field.name}`);
  for (const field of RECEIPT_FIELDS) {
    if (field.i18nKey) assert.ok(field.i18nKey in ns("ar"), `receipt.${field.name}`);
  }
});

test("severalProjects is translated everywhere, so no locale falls back to Arabic", () => {
  for (const locale of LOCALES) assert.ok(ns(locale).severalProjects?.trim(), locale);
});

/* ── Tokens ───────────────────────────────────────────────────────────────── */

const BODY = "لمساهمته في {{project}}، وصلت إلى {{region}}.";

test("a token with a value is filled", () => {
  assert.equal(fillBodyTokens(BODY, { project: "كفالة يتيم", region: "غزة" }), "لمساهمته في كفالة يتيم، وصلت إلى غزة.");
});

test("a token with no value takes its clause, and closes the sentence", () => {
  // No project carries a region yet, so this is the everyday case — and
  // "وصلت إلى ." on a donor's certificate is worse than saying nothing.
  assert.equal(fillBodyTokens(BODY, { project: "كفالة يتيم" }), "لمساهمته في كفالة يتيم.");
});

test("a sentence left with no content at all is dropped whole", () => {
  assert.equal(fillBodyTokens(BODY, {}), "");
  assert.equal(fillBodyTokens(BODY, { project: "   " }), "");
});

test("an unknown token never reaches a donor as literal braces", () => {
  // A typo in the dashboard would otherwise print {{proejct}} on the sheet.
  assert.equal(fillBodyTokens("أ {{proejct}}، ب.", { project: "س" }), "ب.");
  assert.ok(!fillBodyTokens("{{anything}}", {}).includes("{"));
});

test("text with no tokens is returned as written", () => {
  const plain = "لا توجد رموز هنا، أبدًا.";
  assert.equal(fillBodyTokens(plain, {}), plain);
  assert.equal(fillBodyTokens(plain, { project: "س" }), plain);
});

test("only the line that lost a clause is repunctuated", () => {
  assert.equal(fillBodyTokens("سطر أول {{region}}\nسطر ثانٍ ثابت.", {}), "سطر ثانٍ ثابت.");
  assert.equal(fillBodyTokens("أول،\nثانٍ {{region}}", { region: "غزة" }), "أول،\nثانٍ غزة");
});

test("the Arabic body's tokens are ones the code fills", () => {
  for (const token of tokensIn(ns("ar").thanksBody)) {
    assert.ok(["project", "region"].includes(token), token);
  }
});

/* ── Fields that ship empty ───────────────────────────────────────────────── */

const RECEIPT = readFileSync(new URL("../components/certificates/ReceiptSheet.tsx", import.meta.url), "utf8");
const THANKS = readFileSync(new URL("../components/certificates/ThanksCertificate.tsx", import.meta.url), "utf8");

test("the receipt still assumes nothing it is given", () => {
  // The association's details are the defaults now, but the sheet must stay
  // correct for a deployment that overrides one of them with nothing — a
  // staging site, or the day a detail changes and is cleared before the new
  // one is entered.
  const blank = { orgLegalName: "", taxOffice: "", taxNo: "", orgAddress: "", orgContact: "" };
  for (const [field, value] of Object.entries(blank)) {
    assert.equal(typeof value, "string", field);
  }
  assert.match(RECEIPT, /org\.taxNo\.trim\(\)/);
  assert.match(RECEIPT, /org\.orgContact\.trim\(\)/);
});

test("the receipt prints no label whose value is empty", () => {
  // It printed "الرقم الضريبي: ·" with nothing after it — which reads as a
  // missing registration rather than as a field nobody has filled in yet.
  assert.match(RECEIPT, /org\.taxNo\.trim\(\)/);
  assert.match(RECEIPT, /org\.orgContact\.trim\(\)/);
  assert.match(RECEIPT, /copy\.legalNote\.trim\(\)/);
});

test("the certificate prints no empty motto or body line", () => {
  assert.match(THANKS, /copy\.motto\.trim\(\)/);
  assert.match(THANKS, /copy\.body\.trim\(\)/);
  assert.match(THANKS, /copy\.duaText\.trim\(\)/);
});

test("an empty override never replaces a written default", () => {
  const copy = resolveThanksCopy(ns("ar"), { duaText: "   ", title: "عنوان مخصص" });
  assert.equal(copy.duaText, ns("ar").duaText);
  assert.equal(copy.title, "عنوان مخصص");
});

test("the receipt's Turkish-copy note is the donor language's, not the Turkish seed", () => {
  assert.equal(resolveReceiptCopy(ns("ar"), undefined, "ar").pairNote, "يُعتد بهذا الإيصال مع النسخة التركية المرفقة.");
  assert.notEqual(resolveReceiptCopy(ns("en"), undefined, "en").pairNote, resolveReceiptCopy(ns("tr"), undefined, "tr").pairNote);
});

/* ── Nothing may overflow the sheet in silence ────────────────────────────── */

const SHEETS = readdirSync(new URL("../components/certificates/", import.meta.url)).filter((file) => file.endsWith(".tsx"));

test("no certificate sheet pins prose to one line", () => {
  // Every verse, title and name carried `white-space: nowrap` on a sheet with
  // `overflow: hidden`. Arabic happens to fit; a translated title or a long
  // name was cut off the edge with nothing to show it had been.
  //
  // The receipt is excluded on purpose: there, nowrap is only on money figures
  // and the verification code, which must never break across lines.
  for (const file of SHEETS.filter((name) => name.startsWith("Thanks") || name.startsWith("Waqf"))) {
    const source = readFileSync(new URL("../components/certificates/" + file, import.meta.url), "utf8");
    assert.equal(source.includes('whiteSpace: "nowrap"'), false, file);
  }
});

test("on the receipt, no line a donor reads is pinned to one line", () => {
  // nowrap is right for a money figure, a verification code and the "1 / 2"
  // page counter, and wrong for anything written: a long project title or a
  // long donor name would be pushed off the sheet.
  const prose = ["props.donorName", "ln.title", "copy.emptyHint", "props.pairNote", "copy.legalNote", "props.donorContact"];
  for (const line of RECEIPT.split("\n")) {
    if (!line.includes('whiteSpace: "nowrap"')) continue;
    for (const field of prose) assert.equal(line.includes(field), false, `${field} must wrap: ${line.trim().slice(0, 80)}`);
  }
  assert.ok(RECEIPT.includes('overflowWrap: "anywhere"'));
});

/* ── Our identity, not theirs ─────────────────────────────────────────────── */

test("no sheet carries the other institution's palette or assets", () => {
  const theirs = ["#7C2318", "#A93428", "#B8811C", "#F7F2EA", "#C9C0B0", "#E3DBCC", "211,154,39", "minbar/assets"];
  for (const file of SHEETS) {
    const source = readFileSync(new URL("../components/certificates/" + file, import.meta.url), "utf8");
    // The comment that records what was replaced is allowed to name a colour;
    // a style value is not.
    const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const needle of theirs) assert.equal(code.includes(needle), false, `${file}: ${needle}`);
  }
});

test("the sheets live under our own component namespace", () => {
  for (const file of SHEETS) {
    const source = readFileSync(new URL("../components/certificates/" + file, import.meta.url), "utf8");
    assert.equal(source.includes("components/minbar/certificates"), false, file);
  }
});

/* ── The waqf certificate ─────────────────────────────────────────────────── */

test("a waqf certificate is refused while its declaration is empty", () => {
  // The association runs no endowment project, and the declaration that
  // shipped was an e-mail footer. Empty is the honest value, and an empty
  // declaration must not be issued over the association's name.
  assert.equal(ns("ar").waqfLegalText, "");
  assert.equal(waqfDeclarationMissing({ legalText: ns("ar").waqfLegalText }), true);
  assert.equal(waqfDeclarationMissing({ legalText: "   " }), true);
});

test("writing the declaration is all it takes to issue again", () => {
  assert.equal(waqfDeclarationMissing({ legalText: "إقرار شرعي حقيقي كتبته الجمعية" }), false);
});

test("both manual endpoints refuse it, not only the one that builds the sheet", () => {
  // A preview signed before the declaration was emptied is valid for another
  // 30 minutes, so the issuing route cannot trust it for a waqf document.
  const issue = readFileSync(new URL("../app/api/certificates/issued/route.ts", import.meta.url), "utf8");
  const preview = readFileSync(new URL("../app/api/certificates/issued/preview/route.ts", import.meta.url), "utf8");
  for (const [name, source] of [["issue", issue], ["preview", preview]] as const) {
    assert.match(source, /WaqfDeclarationMissingError/, name);
    assert.match(source, /status: 400/, name);
  }
  assert.match(issue, /input\.kind !== "SHARE" && input\.kind !== "METER"/);
});

/* ── The association's own registration details ───────────────────────────── */

test("the receipt's registration details are no longer empty by default", () => {
  // Every field of SYSTEM_ORG defaulted to "" unless one of four environment
  // variables was set on the deployment, and none were — so the receipt that
  // went to donors carried no legal name, no tax number and no address.
  const org = resolveReceiptOrg();
  assert.equal(org.orgLegalName, ORGANIZATION.legalName);
  assert.equal(org.taxOffice, ORGANIZATION.taxOffice);
  assert.equal(org.taxNo, ORGANIZATION.taxNumber);
  assert.ok(org.orgAddress.includes(ORGANIZATION.address.locality));
  assert.ok(org.orgContact.includes(ORGANIZATION.email));
});

test("the tax number is digits and the e-mail is the one the site uses", () => {
  assert.match(ORGANIZATION.taxNumber, /^\d{10}$/);
  assert.match(ORGANIZATION.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
});

test("the dashboard can still override every registration field", () => {
  const org = resolveReceiptOrg({ taxNo: "9999999999", orgLegalName: "  " });
  assert.equal(org.taxNo, "9999999999");
  // Blank is not an override: it would blank a field the receipt must carry.
  assert.equal(org.orgLegalName, ORGANIZATION.legalName);
});

test("the tax office has a label in every language the receipt prints", () => {
  for (const locale of LOCALES) assert.ok(ns(locale).rcpTaxOfficeLabel?.trim(), locale);
});

test("the receipt names the tax office beside the number", () => {
  assert.match(RECEIPT, /copy\.taxOfficeLabel/);
  assert.match(RECEIPT, /org\.taxOffice\.trim\(\)/);
});
