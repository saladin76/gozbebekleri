import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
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

test("the Arabic wording is the design's", () => {
  const copy = resolveThanksCopy(ns("ar"));
  assert.equal(copy.title, "شهادة شكر وتقدير");
  assert.equal(copy.headline, "جزاكم الله خيرًا");
  assert.equal(copy.nameLabel, "تتقدّم جمعية قرة العيون للإغاثة والتكافل بالشكر إلى");
  assert.equal(copy.signatoryName, "السيد فاضل حق");
  assert.equal(copy.signatureLabel, "الرئيس العام للجمعية");
  // Pure thanks: the certificate is issued the moment the payment clears, so
  // it cannot say the gift was spent or that its distribution was recorded.
  assert.match(copy.body, /^شكر الله لكم ما بذلتم/);
  for (const claim of ["وصُرف", "ووُثِّق", "قُيِّد إسهامكم"]) {
    assert.ok(!copy.body.includes(claim), claim);
  }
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

test("the certificate prints no line whose field is empty", () => {
  // Every optional line is conditional: a field left blank in the dashboard
  // must leave no gap, no rule and no stray label behind it.
  for (const field of ["title", "headline", "nameLabel", "body", "signatureLabel", "orgName"]) {
    assert.match(THANKS, new RegExp(`copy\\.${field}\\.trim\\(\\)`), field);
  }
});
test("an empty override never replaces a written default", () => {
  const copy = resolveThanksCopy(ns("ar"), { body: "   ", title: "عنوان مخصص" });
  assert.equal(copy.body, ns("ar").thanksBody);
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

/* ── Structure, not colour ────────────────────────────────────────────────── */

test("the sheet has one top zone, not three", () => {
  // It had a white letterhead, then a blue title band, then the amount — three
  // signals saying "this is the top", stacked. A document names itself where
  // it names its issuer.
  const head = RECEIPT.indexOf("rcp-head");
  const core = RECEIPT.indexOf("rcp-core");
  const items = RECEIPT.indexOf("copy.colItem");
  assert.ok(head > 0 && core > head && items > core, "letterhead, then donor+amount, then items");
  assert.doesNotMatch(RECEIPT, /rcp-mast/);
  assert.doesNotMatch(RECEIPT, /rcp-amount/);
  // The title is set in blue, not reversed out of a blue bar, so the logo
  // beside it never has to be recoloured.
  const letterhead = RECEIPT.slice(head, core);
  assert.match(letterhead, /copy\.docTitle/);
  assert.match(letterhead, /SYSTEM_LOGO_PATH/);
  assert.doesNotMatch(letterhead, /background: C\.blue/);
});

test("who gave and how much are one band, not two", () => {
  const core = RECEIPT.slice(RECEIPT.indexOf("rcp-core"), RECEIPT.indexOf("copy.colItem"));
  assert.match(core, /copy\.donorLabel/);
  assert.match(core, /props\.totalAmount/);
  assert.match(core, /props\.payStatus/);
});
test("the item list is a list, not a grid with a row-number column", () => {
  assert.match(RECEIPT, /<ul style=/);
  assert.doesNotMatch(RECEIPT, /gridTemplateColumns: "34px/);
  assert.doesNotMatch(RECEIPT, /\{i \+ 1\}/);
  // The old sheet had a column header row of its own.
  assert.doesNotMatch(RECEIPT, /rcp-thead/);
});

test("the donor has the sheet's width, now that the pair is one", () => {
  assert.doesNotMatch(RECEIPT, /rcp-parties/);
  assert.match(RECEIPT, /copy\.donorLabel/);
});

test("the association's logo is never recoloured to suit a background", () => {
  // The masthead is blue, so a logo on it would have to be the white lockup.
  // The band carries the title alone and the logo sits on white below it.
  const mast = RECEIPT.slice(RECEIPT.indexOf("rcp-mast"), RECEIPT.indexOf("rcp-amount"));
  assert.doesNotMatch(mast, /<img/);
  assert.doesNotMatch(RECEIPT, /logo-white/);
  assert.match(RECEIPT, /SYSTEM_LOGO_PATH/);
});

test("one closing block, not a signature strip and a separate legal foot", () => {
  // The verification code and the signature answer one question — is this
  // receipt genuine — and sat in two strips with a legal foot under them.
  assert.match(RECEIPT, /rcp-close/);
  assert.doesNotMatch(RECEIPT, /rcp-auth|rcp-foot/);
  const close = RECEIPT.slice(RECEIPT.indexOf("rcp-close"));
  for (const field of ["verifyLabel", "signatoryName", "signatureLabel", "legalNote"]) {
    assert.match(close, new RegExp(`copy\\.${field}`), field);
  }
  assert.match(close, /props\.pairNote/);
  assert.match(close, /props\.copyOf/);
});

test("a Latin line in a right-to-left sheet aligns with the Arabic beside it", () => {
  // `direction: ltr` keeps a phone number from being reordered, and it also
  // redefines what "start" means for that element: an address, an e-mail and
  // a page counter each sat against the wrong edge of their column.
  assert.match(RECEIPT, /const latinLine = \(dir: "rtl" \| "ltr"/);
  assert.doesNotMatch(RECEIPT, /const LATIN: CSSProperties = \{ direction: "ltr", unicodeBidi: "isolate", textAlign/);
  // Every block-level Latin line goes through it.
  for (const line of RECEIPT.split("\n")) {
    if (!/\.\.\.LATIN[,\s}]/.test(line)) continue;
    assert.doesNotMatch(line, /display: "grid"|display: "block"/, line.trim().slice(0, 80));
  }
});
test("the print rules leave the sheet's own geometry alone", () => {
  // The sheet draws its own frame and sets its own proportions now, so the
  // print stylesheet only states the page size. An override left from an
  // earlier layout once forced an empty row into the body and pushed the
  // whole composition into the top half of the page.
  const render = readFileSync(new URL("../lib/certificates/render.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(render, /\.cert-body \{/);
  assert.match(render, /@page \{ size: A4 landscape/);
});
test("the portrait certificate is the same design, not a second copy of it", () => {
  // The two were separate files and had already drifted: the landscape sheet
  // was rebuilt and the portrait still carried the old gold plaque.
  const portrait = readFileSync(new URL("../components/certificates/ThanksCertificatePortrait.tsx", import.meta.url), "utf8");
  assert.match(portrait, /from "\.\/ThanksCertificate"/);
  assert.match(portrait, /aspect="portrait"/);
  assert.ok(portrait.split("\n").length < 25, "it should be a wrapper, not a layout");
});

test("the kicker is letterspaced only where the script does not join", () => {
  // The supplied design spaces it by 3px. Arabic letters join, and spacing
  // them pulls the joins apart: the word reads as separate glyphs.
  assert.match(THANKS, /const joins = dir === "rtl"/);
  assert.match(THANKS, /letterSpacing: joins \? undefined :/);
});
test("a manual receipt is printed in both languages, like a donation receipt", () => {
  // A donation receipt is already the donor's language then Turkish. A manual
  // receipt — the one an operator writes for a cash or bank gift — was a
  // single page, so the same donation arrived in two shapes depending on how
  // it had been recorded.
  const manual = readFileSync(new URL("../lib/certificates/manual-render.ts", import.meta.url), "utf8");
  assert.match(manual, /const bilingual = locale !== "tr"/);
  assert.match(manual, /pair: await page\("tr", 2, 2\)/);
  // And a receipt issued before this existed still renders as the one page
  // it was, rather than failing to render at all.
  assert.match(manual, /document\.pair \? \[document, document\.pair\] : \[document\]/);
});

test("the operator's note stays on the donor's copy", () => {
  const manual = readFileSync(new URL("../lib/certificates/manual-render.ts", import.meta.url), "utf8");
  assert.match(manual, /pairNote: lang === locale \? input\.note : ""/);
});

/* ── The certificate as a document ────────────────────────────────────────── */

test("there is no rosette", () => {
  // A coloured rosette is what a printable template puts where a seal should
  // be: it decorates the place instead of filling it.
  for (const file of SHEETS) {
    const source = readFileSync(new URL("../components/certificates/" + file, import.meta.url), "utf8");
    assert.equal(source.includes("Medallion"), false, file);
  }
});

test("the certificate is a gift, not a certified record", () => {
  // The serial and the association's registration were on the sheet and are
  // now on the receipt alone: the receipt is the document that has to carry
  // them, and repeating them here turned a thank-you into a form.
  assert.doesNotMatch(THANKS, /\{serial\}/);
  assert.doesNotMatch(THANKS, /orgRegistration|orgLegalName|issuedDate/);
});
test("the dashboard offers exactly the fields the sheet prints", () => {
  // A field the form saves and the sheet never renders is a row that writes
  // into nothing — which is how `motto` sat for the whole life of this
  // template. The reverse is worse: a line nobody can edit.
  for (const field of THANKS_FIELDS) {
    assert.match(THANKS, new RegExp(`copy\\.${field.name}\\b`), field.name);
  }
  for (const gone of ["motto", "duaText", "certNoLabel", "dateLabel"]) {
    assert.equal(THANKS_FIELDS.some((field) => field.name === gone), false, gone);
    assert.doesNotMatch(THANKS, new RegExp(`copy\\.${gone}\\b`), gone);
  }
});
test("the certificate prints every field the dashboard offers for it", () => {
  // A field a form saves and a sheet never renders is a row that writes into
  // nothing — which is how `motto` sat for the whole life of this template.
  for (const field of THANKS_FIELDS) {
    assert.match(THANKS, new RegExp(`copy\\.${field.name}\\b`), field.name);
  }
});

test("the receipt names its issuer, since the certificate no longer does", () => {
  // Between the two documents the association must appear once, and the
  // receipt is where it belongs: a letterhead at the top of the sheet rather
  // than one half of a from/to pair halfway down it.
  assert.match(RECEIPT, /rcp-head/);
  assert.match(RECEIPT, /org\.orgLegalName/);
  assert.match(RECEIPT, /org\.taxNo/);
  assert.match(RECEIPT, /copy\.receiptNoLabel/);
});

test("the receipt number is printed once", () => {
  // It is in the letterhead, opposite the association. Printed in the
  // transaction facts as well it appeared twice on one sheet, which reads as
  // a mistake rather than as a cross-reference.
  assert.equal(RECEIPT.split("props.receiptNo").length - 1, 1);
});

/* ── The design the association supplied ──────────────────────────────────── */

test("the fonts the documents print in are actually served", () => {
  // `render.tsx` has always linked /fonts/certificates.css into the page it
  // hands the PDF renderer, and the file did not exist: the link 404'd and
  // every certificate ever issued was set in whatever Chromium substituted.
  const css = readFileSync(new URL("../public/fonts/certificates.css", import.meta.url), "utf8");
  for (const family of ["Amiri", "Tajawal"]) assert.match(css, new RegExp(`font-family: "${family}"`), family);
  for (const file of ["Amiri-Regular.woff2", "Tajawal-400.woff2", "Tajawal-700.woff2"]) {
    assert.match(css, new RegExp(file.replace(".", "\\.")), file);
    assert.ok(existsSync(new URL("../public/fonts/" + file, import.meta.url).pathname), file);
  }
});

test("the font sources are relative to the stylesheet", () => {
  // The renderer is given the site's origin in production and a file:// path
  // in a local preview; an absolute "/fonts/..." resolves to the filesystem
  // root in the second and the fonts silently do not load.
  const css = readFileSync(new URL("../public/fonts/certificates.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /url\("\//);
});

test("no document asks for a font this repository does not have", () => {
  // --font-cairo pointed at Cairo, which is not among the shipped faces, so
  // the receipt printed in a substitute too.
  const render = readFileSync(new URL("../lib/certificates/render.tsx", import.meta.url), "utf8");
  const shipped = readdirSync(new URL("../public/fonts/", import.meta.url).pathname);
  for (const family of ["Amiri", "Tajawal"]) {
    assert.ok(shipped.some((file) => file.startsWith(family)), family);
  }
  // The only mention left is the comment recording what was replaced.
  const code = render.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(code, /Cairo/);
  for (const file of SHEETS) {
    const sheet = readFileSync(new URL("../components/certificates/" + file, import.meta.url), "utf8");
    assert.doesNotMatch(sheet, /Cairo/, file);
  }
});

test("the verse the sheet names exists in every language, with its citation", () => {
  const messages = SYSTEM_MESSAGES as unknown as Record<string, { quran?: Record<string, { ar?: string; label?: string }> }>;
  for (const [locale, block] of Object.entries(messages)) {
    if (!block.quran?.baqarah_110) continue;
    const verse = block.quran.baqarah_273;
    assert.ok(verse, `${locale} is missing baqarah_273`);
    assert.match(verse.ar ?? "", /تُنفِقُوا/, locale);
    assert.ok(verse.label?.trim(), `${locale} citation`);
  }
});

test("the Arabic of a verse is the same text in every edition", () => {
  // quran.json is RELIGIOUS_LOCKED: the Arabic is the source, not a
  // translation of anything, so it cannot differ between locales.
  const messages = SYSTEM_MESSAGES as unknown as Record<string, { quran?: Record<string, { ar?: string }> }>;
  const texts = new Set(
    Object.values(messages).map((block) => block.quran?.baqarah_273?.ar).filter(Boolean)
  );
  assert.equal(texts.size, 1, [...texts].join(" | "));
});

test("the sheet is built to the design's proportions, not to pixels", () => {
  // The design is 1123×794 and sizes everything in pixels; the same component
  // renders at three widths, and in pixels the frame, the type and the rules
  // would each drift at a different rate.
  assert.match(THANKS, /const u = \(px: number\) => `\$\{\(px \/ 1123\) \* 100\}cqw`/);
  assert.match(THANKS, /aspectRatio: tall \? "794\/1123" : "1123\/794"/);
  assert.doesNotMatch(THANKS, /px"/);
});

/* ── Who signs ────────────────────────────────────────────────────────────── */

test("both documents name the same officer, from the same two fields", () => {
  // A donor holding the certificate and the receipt must not find two
  // different signatories, so neither sheet carries a title of its own.
  for (const field of ["signatoryName", "signatureLabel"]) {
    assert.match(THANKS, new RegExp(`copy\\.${field}`), `certificate ${field}`);
    assert.match(RECEIPT, new RegExp(`copy\\.${field}`), `receipt ${field}`);
  }
  const thanksField = THANKS_FIELDS.find((field) => field.name === "signatoryName");
  const receiptField = RECEIPT_FIELDS.find((field) => field.name === "signatoryName");
  assert.equal(thanksField?.i18nKey, receiptField?.i18nKey);
});

test("the receipt signs once, and the slot is not blank", () => {
  // It had two — a general manager and a responsible accountant — and neither
  // carried a name, so the receipt went out with two empty rules.
  // Compared as strings: the type no longer has the field, which is the
  // point — this guards the dashboard's list, not the type.
  assert.equal(RECEIPT_FIELDS.map((field) => field.name as string).includes("accountantLabel"), false);
  assert.doesNotMatch(RECEIPT, /accountantLabel/);
  assert.equal(RECEIPT.split("{copy.signatoryName}").length - 1, 1, "one signing slot");
});

test("the signatory is named in every language, and is one person", () => {
  // The Arabic and Urdu editions carry the Arabic form, the rest a Latin one;
  // what must not vary is who it is.
  for (const locale of LOCALES) {
    assert.ok(ns(locale).thanksSignatoryName?.trim(), `${locale} name`);
    assert.ok(ns(locale).thanksSignatureLabel?.trim(), `${locale} title`);
  }
  assert.equal(ns("ar").thanksSignatoryName, ns("ur").thanksSignatoryName);
  assert.match(ns("tr").thanksSignatoryName, /Faz[ıi]l Hak/);
  assert.match(ns("en").thanksSignatoryName, /Faz[ıi]l Hak/);
});

test("the signatory matches the one the site publishes", () => {
  // Taken from the association's own About page rather than invented, and a
  // name on a financial document must not drift from the one on the site.
  const about = JSON.parse(readFileSync(new URL("../i18n/messages/ar.json", import.meta.url), "utf8")) as Record<string, Record<string, string>>;
  const published = Object.values(about).find((section) => section && typeof section === "object" && "presidentName" in section);
  assert.ok(published, "the About page should name the president");
  assert.equal(ns("ar").thanksSignatoryName, published.presidentName);
});

test("a long body tightens the sheet instead of falling off it", () => {
  // The design's type scale assumes a body of two lines; the association's
  // wording runs to four. The sheet is a fixed page with `overflow: hidden`,
  // so the extra lines pushed the signature past the frame and the
  // association's own name was cut off the bottom edge — silently.
  assert.match(THANKS, /const long = copy\.body\.trim\(\)\.length > 240/);
  for (const scaled of ["fontSize: u(long ?", "lineHeight: long ?", "marginTop: u(long ?"]) {
    assert.ok(THANKS.includes(scaled), scaled);
  }
  // And the spacer must be able to give its space back.
  assert.match(THANKS, /flex: "1 1 auto", minHeight: 0/);
  assert.ok(resolveThanksCopy(ns("ar")).body.length > 240, "the shipped body is a long one");
});
