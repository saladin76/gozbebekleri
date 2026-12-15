import assert from "node:assert/strict";
import { test } from "node:test";

process.env.CARD_ENCRYPTION_KEY ||= "test-key-for-unit-tests-only";

import { toStripeMinorUnits } from "../lib/stripe-amount";
import { validateDonationInput, MAX_DONATION_AMOUNT } from "../lib/donation-input";
import { safeAuthCallback } from "../lib/auth-safe-callback";
import {
  encryptCard,
  decryptCard,
  isLegacyCiphertext,
  isPlausiblePan,
  detectCardType,
  lastFour,
} from "../lib/card-crypto";
import { sanitizeEditorHtml } from "../lib/sanitize-html";

// ── Stripe minor units ───────────────────────────────────────────────────────
// Three-decimal currencies were charged with *100, i.e. a tenth of the
// donation. KWD, BHD, OMR and JOD are all offered to donors.

test("three-decimal currencies use 1/1000 and round to a multiple of 10", () => {
  for (const code of ["kwd", "bhd", "omr", "jod"]) {
    assert.equal(toStripeMinorUnits(100, code), 100_000, code);
    assert.equal(toStripeMinorUnits(10, code), 10_000, code);
    assert.equal(toStripeMinorUnits(12.345, code) % 10, 0, `${code} must be a multiple of 10`);
  }
});

test("zero-decimal currencies are not multiplied", () => {
  assert.equal(toStripeMinorUnits(1000, "jpy"), 1000);
  assert.equal(toStripeMinorUnits(5000, "krw"), 5000);
});

test("ordinary two-decimal currencies are unchanged", () => {
  for (const code of ["usd", "eur", "gbp", "try", "sar", "aed"]) {
    assert.equal(toStripeMinorUnits(100, code), 10_000, code);
  }
});

test("currency case and a missing code do not change the result", () => {
  assert.equal(toStripeMinorUnits(100, "KWD"), 100_000);
  assert.equal(toStripeMinorUnits(100, ""), 10_000);
});

// ── Donation input ───────────────────────────────────────────────────────────
// Amounts used to be summed straight from the request body.

test("a sound donation passes", () => {
  assert.equal(
    validateDonationInput({ items: [{ amount: 100 }], currency: "USD", teamSupport: 0, total: 100 }),
    null
  );
});

test("amounts that are not positive finite numbers are rejected", () => {
  for (const amount of [-50, 0, NaN, Infinity, "100", null, undefined, MAX_DONATION_AMOUNT + 1]) {
    const result = validateDonationInput({
      items: [{ amount }],
      currency: "USD",
      teamSupport: 0,
      total: 100,
    });
    assert.ok(result, `expected rejection for ${String(amount)}`);
  }
});

test("category items are checked too, and negative team support is rejected", () => {
  assert.ok(
    validateDonationInput({
      items: [{ amount: 10 }],
      categoryItems: [{ amount: -1 }],
      currency: "USD",
      teamSupport: 0,
      total: 9,
    })
  );
  assert.ok(
    validateDonationInput({ items: [{ amount: 10 }], currency: "USD", teamSupport: -5, total: 5 })
  );
});

test("an unsupported currency never reaches the gateway", () => {
  assert.ok(validateDonationInput({ items: [{ amount: 10 }], currency: "XYZ", teamSupport: 0, total: 10 }));
  assert.equal(
    validateDonationInput({ items: [{ amount: 10 }], currency: "kwd", teamSupport: 0, total: 10 }),
    null
  );
});

// ── Auth callback allow-list ─────────────────────────────────────────────────
// `callbackUrl` was passed straight to signIn() and router.replace().

test("off-site and malformed callbacks fall back to the locale home", () => {
  for (const hostile of [
    "https://evil.tld",
    "//evil.tld",
    "/\\evil.tld",
    "https://user:pass@evil.tld/",
    "/api/users/1",
    "/ar/auth/signin",
    null,
    undefined,
    "undefined",
    42,
  ]) {
    assert.equal(safeAuthCallback(hostile, "ar"), "/ar", `expected rejection for ${String(hostile)}`);
  }
});

test("same-site paths are preserved", () => {
  assert.equal(safeAuthCallback("/ar/profile", "ar"), "/ar/profile");
  assert.equal(safeAuthCallback("/ar/campaigns?x=1", "ar"), "/ar/campaigns?x=1");
});

// ── Saved-card storage ───────────────────────────────────────────────────────

test("a PAN round-trips and the ciphertext is the authenticated format", () => {
  const pan = "4242424242424242";
  const stored = encryptCard(pan);
  assert.equal(decryptCard(stored), pan);
  assert.equal(isLegacyCiphertext(stored), false);
});

test("tampered ciphertext fails instead of decrypting to altered bytes", () => {
  const stored = encryptCard("4242424242424242");
  const parts = stored.split(":");
  parts[3] = parts[3].replace(/.$/, (d) => (d === "0" ? "1" : "0"));
  assert.throws(() => decryptCard(parts.join(":")));
});

test("legacy CBC rows are still readable and are reported as legacy", async () => {
  const crypto = await import("node:crypto");
  const pan = "4242424242424242";
  const key = crypto.createHash("sha256").update(process.env.CARD_ENCRYPTION_KEY!).digest();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
  const legacy =
    iv.toString("hex") +
    ":" +
    Buffer.concat([cipher.update(pan, "utf8"), cipher.final()]).toString("hex");
  assert.equal(decryptCard(legacy), pan);
  assert.equal(isLegacyCiphertext(legacy), true);
});

test("card numbers are Luhn-checked and branded", () => {
  assert.equal(isPlausiblePan("4242424242424242"), true);
  assert.equal(isPlausiblePan("4242424242424241"), false);
  assert.equal(isPlausiblePan("123"), false);
  assert.equal(detectCardType("4242424242424242"), "visa");
  assert.equal(lastFour("4242 4242 4242 4242"), "4242");
});

// ── Blog HTML ────────────────────────────────────────────────────────────────

test("editor HTML keeps its structure", () => {
  assert.equal(sanitizeEditorHtml("<p>hello <b>world</b></p>"), "<p>hello <b>world</b></p>");
  assert.match(sanitizeEditorHtml('<a href="https://ok.tld">c</a>'), /href="https:\/\/ok\.tld"/);
  assert.match(sanitizeEditorHtml('<iframe src="https://www.youtube.com/embed/x"></iframe>'), /iframe/);
});

test("script, inline handlers and javascript: URLs are stripped", () => {
  for (const hostile of [
    "<script>alert(1)</script><p>x</p>",
    "<img src=x onerror=alert(1)>",
    '<a href="javascript:alert(1)">c</a>',
    "<style>body{display:none}</style><p>y</p>",
  ]) {
    const clean = sanitizeEditorHtml(hostile);
    assert.doesNotMatch(clean, /<script|onerror|javascript:|<style/i, hostile);
  }
});

// ── Bank account validation ──────────────────────────────────────────────────
// A wrong IBAN sends a donor's transfer to a stranger, and nothing downstream
// would notice, so the shape is checked before it can be stored.

test("IBANs are shape-checked and normalised", async () => {
  const { isPlausibleIban, normalizeIban, SEED_BANKS } = await import("../lib/bank-accounts");

  for (const bank of SEED_BANKS) {
    for (const currency of bank.currencies) {
      assert.equal(isPlausibleIban(currency.iban), true, `${bank.slug} ${currency.code}`);
    }
  }

  assert.equal(isPlausibleIban("TR79 0020 5000 0080 2385 8000 05"), true);
  assert.equal(normalizeIban("tr79 0020 5000 0080 2385 8000 05"), "TR790020500000802385800005");
  for (const junk of ["", "not-an-iban", "1234", "TRX90020500000802385800005"]) {
    assert.equal(isPlausibleIban(junk), false, junk);
  }
});

test("an account is rejected without a holder, a slug or a valid IBAN", async () => {
  const { validateBankAccount } = await import("../lib/bank-accounts");

  const sound = {
    slug: "ziraat-bankasi",
    name: "T.C. Ziraat Bankası",
    holder: "GÖZBEBEKLERİ",
    currencies: [{ code: "TL", iban: "TR700001000826824677025004" }],
  };
  assert.equal(validateBankAccount(sound), null);

  assert.ok(validateBankAccount({ ...sound, holder: "  " }));
  assert.ok(validateBankAccount({ ...sound, name: "" }));
  assert.ok(validateBankAccount({ ...sound, slug: "Not A Slug" }));
  assert.ok(validateBankAccount({ ...sound, currencies: [] }));
  assert.ok(validateBankAccount({ ...sound, currencies: [{ code: "TL", iban: "nonsense" }] }));
  assert.ok(validateBankAccount({ ...sound, currencies: [{ code: "TL", iban: "" }] }));
  assert.ok(validateBankAccount({ ...sound, currencies: [{ code: "", iban: sound.currencies[0].iban }] }));
});
