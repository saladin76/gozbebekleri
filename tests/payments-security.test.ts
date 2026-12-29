import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";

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
import { parseLimit, parsePage } from "../lib/pagination";

process.env.NEXTAUTH_SECRET ||= "test-nextauth-secret-for-unit-tests-only";
import { mintDonationFailToken, donationFailTokenMatches } from "../lib/donations/fail-token";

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

// ── Pagination ───────────────────────────────────────────────────────────────

test("pagination rejects non-numeric input instead of passing NaN to Prisma", () => {
  for (const junk of ["abc", "", "   ", null, "NaN", "Infinity"]) {
    assert.equal(parsePage(junk), 1, `page: ${junk}`);
    assert.equal(parseLimit(junk), 10, `limit: ${junk}`);
  }
});

test("pagination clamps out-of-range values", () => {
  assert.equal(parsePage("-5"), 1);
  assert.equal(parsePage("0"), 1);
  assert.equal(parseLimit("999999"), 100);
  assert.equal(parseLimit("0"), 1);
  assert.equal(parseLimit("-1"), 1);
  assert.equal(parseLimit("999999", { max: 500 }), 500);
});

test("pagination accepts ordinary values and truncates fractions", () => {
  assert.equal(parsePage("3"), 3);
  assert.equal(parseLimit("25"), 25);
  assert.equal(parseLimit("25.9"), 25);
});

// ── Donation fail-token ───────────────────────────────────────────────────────
// PATCH /api/donations/[id]/fail used to require a session, which most donors
// (guests) never have — silently defeating that fix for most real callers.
// The token lets the browser that just created a donation prove it without one.

test("a minted fail-token verifies for its own donation id, and no other", () => {
  const token = mintDonationFailToken("donation-1");
  assert.equal(typeof token, "string");
  assert.equal(donationFailTokenMatches("donation-1", token), true);
  assert.equal(donationFailTokenMatches("donation-2", token), false);
});

test("a tampered or malformed token never matches", () => {
  const token = mintDonationFailToken("donation-1")!;
  assert.equal(donationFailTokenMatches("donation-1", token.slice(0, -1) + (token.at(-1) === "0" ? "1" : "0")), false);
  for (const bad of [undefined, null, "", "not-hex", 12345, token.toUpperCase()]) {
    assert.equal(donationFailTokenMatches("donation-1", bad), false, String(bad));
  }
});

test("minting is deterministic for the same id and differs across ids", () => {
  assert.equal(mintDonationFailToken("donation-1"), mintDonationFailToken("donation-1"));
  assert.notEqual(mintDonationFailToken("donation-1"), mintDonationFailToken("donation-2"));
});

// ── The merchant password must never reach a log ─────────────────────────────
// The PayFor hash is sha1(fields + MerchantPass). The initiate route logged that input
// string — the password in cleartext, on every 3D Secure initiation — beside a `merchantPass`
// field masked to three characters.

test("the PayFor initiate route never logs the hash input or the merchant password", () => {
  const route = readFileSync("app/api/payfor/3dpay/initiate/route.ts", "utf8");
  const logged = route.matchAll(/console\.\w+\(([\s\S]*?)\n\s*\}\);/g);
  for (const [block] of logged) {
    assert.ok(!/\bhashInput\b/.test(block), "a console call still logs the hash input");
    assert.ok(
      !/^\s*merchantPass[,:]/m.test(block),
      "a console call still logs the merchant password",
    );
  }
  assert.ok(!route.includes("const hashInput"), "the hash input string is still assembled");
});

// ── No card may be kept server-side for an automatic retry ───────────────────
// Storing a CVC past authorization breaches PCI DSS, and this Stripe account has no raw-card-data
// access, so such a charge would be refused anyway. The machinery for it was built, left wired to
// nothing, and read as an unfinished feature. These tests keep it from being finished.

test("no card stash module exists", () => {
  assert.equal(
    existsSync("lib/payments/fallback-card.ts"),
    false,
    "the encrypted card stash is back",
  );
});

test("the PayFor failure path does not build a Stripe payment method from a card", () => {
  const fallback = readFileSync("lib/payments/payfor-stripe-fallback.ts", "utf8");
  assert.ok(!fallback.includes("paymentMethods.create"), "a PAN is being sent to Stripe");
  assert.ok(!/\bcvc\b/.test(fallback), "a CVC is in the failure path");
  assert.ok(!fallback.includes("consumeFallbackCard"), "the card stash is being read again");
});

test("the initiate route accepts no card for stashing", () => {
  const route = readFileSync("app/api/payfor/3dpay/initiate/route.ts", "utf8");
  assert.ok(!route.includes("fallbackCard"), "the initiate body takes a card to keep");
  assert.ok(!route.includes("stashFallbackCard"), "the initiate route stashes a card");
});

test("the donor's own retry path is still there", () => {
  // Removing the server-side re-charge is only safe because this exists: a fresh donation, then
  // Stripe Checkout, where the card is entered on Stripe's page.
  const page = readFileSync("app/[locale]/donation-failed/page.tsx", "utf8");
  assert.match(page, /\/api\/donations\/\$\{donation\.id\}\/retry/);
  assert.match(page, /\/api\/stripe\/checkout/);
});
